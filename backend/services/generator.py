from groq import Groq
import random
import json
import re
import os

def _extract_best_json_payload(raw_text):
    """Extract the most relevant JSON payload (dict or list) from mixed model output."""
    if not raw_text:
        return None

    decoder = json.JSONDecoder()
    best_payload = None
    best_score = -1

    # Try JSON starts from both objects and arrays.
    for idx, ch in enumerate(raw_text):
        if ch not in '{[':
            continue
        try:
            payload, _ = decoder.raw_decode(raw_text[idx:])
            score = 0

            if isinstance(payload, dict):
                if 'section' in payload:
                    score += 3
                if 'title' in payload:
                    score += 2
                if isinstance(payload.get('subquestions'), list):
                    score += 6
                if isinstance(payload.get('questions'), list):
                    score += 4
                if isinstance(payload.get('data'), (dict, list)):
                    score += 1
            elif isinstance(payload, list):
                score += 2
                if payload and isinstance(payload[0], dict):
                    score += 2

            if score > best_score:
                best_payload = payload
                best_score = score
        except Exception:
            continue

    return best_payload

def _strip_json_artifacts(raw_text):
    """Remove JSON artifacts while preserving legitimate plain-text question content."""
    if not raw_text:
        return ""

    cleaned = raw_text

    # Strip ```json ... ``` fences entirely (they are raw JSON we never want to show).
    cleaned = re.sub(r'```json[\s\S]*?```', '', cleaned, flags=re.IGNORECASE)

    # For non-JSON fences: strip fence MARKER lines, keep the content inside them.
    # Models often wrap plain-text answers in generic ``` code blocks.
    fence_filtered = []
    for _line in cleaned.splitlines(keepends=True):
        # Strip trailing newlines to test just the line content.
        bare = _line.rstrip('\r\n')
        # A fence marker line is ONLY backticks + optional language name (```python, ``` etc.)
        if re.match(r'^```\w*$', bare):
            continue
        fence_filtered.append(_line)
    cleaned = ''.join(fence_filtered)

    # Remove full JSON-looking blobs that contain question-schema keys.
    cleaned = re.sub(
        r'\{[\s\S]*?"(?:section|subquestions|total_marks|questions|marks_per_question)"[\s\S]*?\}',
        '',
        cleaned,
        flags=re.IGNORECASE,
    )

    # Remove only STRICT JSON-format lines (must start with a quoted key).
    filtered_lines = []
    for line in cleaned.splitlines():
        stripped = line.strip()

        # Bare JSON structural tokens alone on a line.
        if stripped in {'{', '}', '[', ']', '},', '],'}:
            continue

        # Lines that START with a JSON quoted key like "section": ...
        if re.match(r'^"[^"]+"\s*:\s*', stripped):
            continue

        # JSON-ish single-line objects: { ... } or { ... },
        if re.match(r'^\{[^\n]*\},?$', stripped) and '"' in stripped:
            continue

        filtered_lines.append(line)

    cleaned = '\n'.join(filtered_lines)
    cleaned = re.sub(r'\n{3,}', '\n\n', cleaned)
    return cleaned.strip()

def _strip_answer_content(raw_text):
    """Remove direct answers/solutions if a model accidentally includes them."""
    if not raw_text:
        return ""

    cleaned_lines = []
    for line in raw_text.splitlines():
        lower = line.strip().lower()
        if lower.startswith('answer:') or lower.startswith('answers:'):
            continue
        if lower.startswith('solution:') or lower.startswith('solutions:'):
            continue
        if lower.startswith('final answer:'):
            continue
        cleaned_lines.append(line)

    cleaned = '\n'.join(cleaned_lines)
    cleaned = re.sub(r'\n{3,}', '\n\n', cleaned)
    return cleaned.strip()


def _strip_markdown_tables(raw_text):
    """Remove markdown table blocks from fallback output."""
    if not raw_text:
        return ""

    lines = raw_text.splitlines()
    kept = []
    i = 0
    while i < len(lines):
        line = lines[i].strip()
        if line.startswith('|') and line.endswith('|'):
            j = i
            block = []
            while j < len(lines):
                candidate = lines[j].strip()
                if candidate.startswith('|') and candidate.endswith('|'):
                    block.append(candidate)
                    j += 1
                else:
                    break

            # Drop full markdown table blocks (header + separator + rows).
            if len(block) >= 2 and ('---' in block[1] or ':--' in block[1] or '--:' in block[1]):
                i = j
                continue

        kept.append(lines[i])
        i += 1

    cleaned = "\n".join(kept)
    cleaned = re.sub(r'\n{3,}', '\n\n', cleaned)
    return cleaned.strip()


def _collect_question_strings(node, out):
    """Recursively gather question-like text fields from JSON payloads."""
    if isinstance(node, dict):
        for key, value in node.items():
            lowered = str(key).lower()
            if lowered in {'text', 'question', 'prompt', 'content', 'statement'} and isinstance(value, str):
                text = value.strip()
                if text:
                    out.append(text)
            else:
                _collect_question_strings(value, out)
    elif isinstance(node, list):
        for item in node:
            _collect_question_strings(item, out)


def _format_payload_as_question_text(payload, section_name='Q', total_marks=20):
    """Turn arbitrary JSON payloads into readable markdown question text."""
    if isinstance(payload, dict):
        # Preferred schema path.
        if isinstance(payload.get('subquestions'), list):
            normalized = {
                'section': payload.get('section', section_name),
                'title': payload.get('title', 'Generated Question'),
                'total_marks': payload.get('total_marks', total_marks),
                'subquestions': payload.get('subquestions', []),
            }
            return format_question_from_json(normalized)

        # Common alternate schema: { questions: [...] }
        if isinstance(payload.get('questions'), list):
            lines = [f"**{section_name}. Generated Question** **({total_marks} marks)**\n"]
            for idx, item in enumerate(payload.get('questions', []), start=1):
                if isinstance(item, dict):
                    text = str(item.get('text') or item.get('question') or '').strip()
                    marks = item.get('marks', '')
                else:
                    text = str(item).strip()
                    marks = ''

                if not text:
                    continue

                marks_text = f" **({marks} marks)**" if marks else ""
                lines.append(f"{idx}. {text}{marks_text}\n")
            return ''.join(lines).strip()

    # Generic recursive fallback for dict/list payloads.
    collected = []
    _collect_question_strings(payload, collected)
    if collected:
        lines = [f"**{section_name}. Generated Question** **({total_marks} marks)**\n"]
        for idx, question in enumerate(collected, start=1):
            lines.append(f"{idx}. {question}\n")
        return ''.join(lines).strip()

    return ''


def _normalize_generated_text(text, pyq_use_tables=False):
    """Final cleanup pass to ensure no JSON artifacts reach UI/PDF preview."""
    cleaned = _strip_json_artifacts(text)
    cleaned = _strip_answer_content(cleaned)
    if not pyq_use_tables:
        cleaned = _strip_markdown_tables(cleaned)
    return cleaned.strip()
def format_question_from_json(data):
    """Convert JSON question structure to formatted markdown"""
    if isinstance(data, list):
        if len(data) > 0 and isinstance(data[0], dict):
            data = data[0]
        else:
            return ""
    
    if not isinstance(data, dict):
        return ""

    output = []
    
    # Section header
    section = data.get('section', 'Q')
    title = data.get('title', 'Concept Analysis')
    total_marks = data.get('total_marks', 20)
    output.append(f"**{section}. {title}** **({total_marks} marks)**\n\n")

    subquestions = data.get('subquestions', [])
    is_single_subq = len(subquestions) == 1

    # Validate total marks so subquestion marks never exceed total.
    expected_per_subq = total_marks // max(len(subquestions), 1)

    for subq in subquestions:
        label = subq.get('label', 'a')
        raw_marks = subq.get('marks', expected_per_subq)
        # Cap subquestion marks so they can't exceed total.
        marks = min(int(raw_marks), total_marks)
        text = subq.get('text', '')
        has_subparts = bool(subq.get('subparts'))

        if is_single_subq:
            # Single subquestion IS the question body — render text directly, no (a) wrapper.
            output.append(f"{text}\n\n")
        else:
            # Multiple subquestions: show (a)/(b) label.
            # Do NOT echo marks when sub-parts carry their own marks.
            marks_hint = '' if has_subparts else f' **({marks} marks)**'
            output.append(f"**({label})** {text}{marks_hint}\n")

        # Table if present
        if subq.get('has_table') and subq.get('table'):
            table_data = subq['table']
            headers = table_data.get('headers', [])
            rows = table_data.get('rows', [])

            if headers and rows:
                output.append("\n")
                output.append("| " + " | ".join(headers) + " |")
                output.append("\n")
                output.append("|" + "|".join(["---" for _ in headers]) + "|")
                output.append("\n")
                for row in rows:
                    output.append("| " + " | ".join(str(cell) for cell in row) + " |")
                    output.append("\n")

        # Subparts (i, ii, etc.) — marks shown here, not on parent.
        if has_subparts:
            subparts = subq.get('subparts', [])
            max_sp_marks = marks // max(len(subparts), 1)
            output.append("\n")
            for subpart in subparts:
                sp_label = subpart.get('label', 'i')
                raw_sp_marks = subpart.get('marks', max_sp_marks)
                sp_marks = min(int(raw_sp_marks), marks)
                sp_text = subpart.get('text', '')
                output.append(f"**({sp_label})** {sp_text} **({sp_marks} marks)**\n\n")

        output.append("\n")

    return ''.join(output)

def generate_paper_content(
    allocation,
    api_key,
    paper_pattern=None,
    priority_scores=None,
    difficulty='medium',
    question_type=50,
    model_name='llama-3.1-8b-instant',
    pyq_use_tables=False,
):
    """
    Generates question paper.
    If paper_pattern is provided, follows that structure.
    Otherwise uses topic allocation.
    
    Args:
        difficulty: 'easy', 'medium', or 'hard'
        question_type: 0-100 (0=Pure Conceptual, 100=Pure Application)
        model_name: Groq model used for generation
        pyq_use_tables: whether PYQ style suggests including data tables
    """
    client = Groq(api_key= os.getenv("GROQ_API_KEY"))
    final_questions = []
    
    # Build difficulty instruction
    difficulty_map = {
        'easy': 'EASY LEVEL: Focus on basic definitions, straightforward concepts, and simple recall. Use clear, direct language.',
        'medium': 'MEDIUM LEVEL: Balance between theory and application. Include some analysis and problem-solving.',
        'hard': 'HARD LEVEL: Advanced concepts, complex scenarios, multi-step problems. Require deep analysis and synthesis.'
    }
    difficulty_instruction = difficulty_map.get(difficulty, difficulty_map['medium'])
    
    # Build question type instruction
    if question_type < 30:
        type_instruction = 'CONCEPTUAL FOCUS: Emphasize definitions, theories, explanations, and fundamental understanding. Minimal practical scenarios.'
    elif question_type < 50:
        type_instruction = 'CONCEPT-HEAVY: Primarily theoretical with some practical examples to illustrate concepts.'
    elif question_type < 70:
        type_instruction = 'BALANCED: Equal mix of theoretical concepts and real-world application scenarios.'
    elif question_type < 85:
        type_instruction = 'APPLICATION-HEAVY: Focus on practical scenarios, case studies, and problem-solving. Theory only when necessary.'
    else:
        type_instruction = 'PURE APPLICATION: Only scenario-based questions requiring analysis, implementation, and real-world problem-solving. No pure theory.'

    table_instruction = (
        'TABLE POLICY: PYQs indicate data/table usage. Include at most ONE compact table in a section, only when it is naturally required by the question.'
        if pyq_use_tables
        else 'TABLE POLICY: PYQs are mostly theory-based. Avoid tables entirely unless absolutely mandatory for technical correctness.'
    )

    # MODE 1: Strict Pattern Matching (Reference Paper)
    if paper_pattern and priority_scores:
        sorted_topics = sorted(priority_scores.items(), key=lambda x: x[1], reverse=True)
        top_topics = [t[0] for t in sorted_topics if t[1] > 0]
        
        for section_name, details in paper_pattern.items():
            # Defensive check for details format
            if isinstance(details, list):
                details = details[0] if len(details) > 0 else {}
            if not isinstance(details, dict):
                details = {}

            count = details.get('questions_to_attempt', details.get('total_questions', 5))
            desc = details.get('description', '')
            marks = details.get('marks_per_question', 1)
            
            # Detect ESE pattern (Questions like Q1, Q2, etc. with 20 marks)
            is_ese_pattern = str(section_name).startswith('Q') and marks >= 20
            
            # Generate appropriate prompt based on pattern type
            if is_ese_pattern:
                # ESE Mumbai University Pattern - Proper 10-mark questions
                prompt = f"""
Generate a professionally formatted question for {section_name} following ESE Mumbai University examination paper format.

**Pattern**: {desc}
**Total Marks**: {marks} marks
**Topics**: {', '.join(top_topics[:min(len(top_topics), 8)])}

**DIFFICULTY**: {difficulty_instruction}
**QUESTION STYLE**: {type_instruction}
**{table_instruction}**

**RELEVANCE RULES**:
- Stay strictly within the listed syllabus topics.
- Keep wording and style aligned with typical PYQ phrasing.
- Do not introduce out-of-syllabus or unrelated subject matter.

**CRITICAL: OUTPUT MUST BE VALID JSON FORMAT**

Return ONLY a valid JSON object (no markdown, no extra text) with this structure:
{{
  "section": "{section_name}",
  "title": "Topic Name (e.g., Regression Analysis and Statistical Inference)",
  "total_marks": {marks},
  "subquestions": [
    {{
      "label": "a",
      "marks": 10,
      "text": "Question text here...",
      "has_table": false,
      "table": null
    }},
    {{
      "label": "b",
      "marks": 10,
      "text": "Question text here...",
            "has_table": false,
            "table": null,
      "subparts": [
        {{
          "label": "i",
          "marks": 5,
          "text": "Calculate/Analyze..."
        }},
        {{
          "label": "ii",
          "marks": 5,
          "text": "Interpret/Explain..."
        }}
      ]
    }}
  ]
}}

**MARKS RULE — CRITICAL**:
- total_marks for the whole question = {marks}.
- Sub-questions (a) and (b) must EACH be worth exactly {marks // 2} marks.
- If sub-question (b) has sub-parts (i) and (ii), they must each be {marks // 4} marks.
- NEVER let displayed marks exceed total_marks in any combination.
- A sub-question that contains sub-parts must NOT show its own mark value in "marks" field — set it equal to the sum of its sub-parts only.

**CONTENT REQUIREMENTS**:
1. Create TWO sub-questions (a) and (b), each worth exactly {marks // 2} marks.
2. Questions must be DESCRIPTIVE/ANALYTICAL/PROBLEM-SOLVING (NOT MCQ).
3. Use academic language: "Explain...", "Analyze...", "Calculate...", "Prove...", "Discuss...", "Compare and contrast..."
4. If including tables, provide ONLY 4-5 data rows with SHORT column headers.
5. Test deep understanding and practical application, not just memorization.
6. University examination standard difficulty.
7. DO NOT provide answers, hints, marking scheme, or solution steps.

Generate ONLY the JSON object, no additional text or markdown formatting.
"""
            else:
                # Other patterns (MCQ, Short Answer, etc.)
                prompt = f"""
Generate {count} professionally formatted exam questions for **{section_name}** exactly like a real university question paper.

**Structure**: {desc}
**Marks per Question**: {marks}
**Topics to Cover**: {', '.join(top_topics[:min(len(top_topics), 10)])}

**DIFFICULTY**: {difficulty_instruction}
**QUESTION STYLE**: {type_instruction}
**{table_instruction}**

**RELEVANCE RULES**:
- Stay strictly within the listed syllabus topics.
- Keep wording and style aligned with typical PYQ phrasing.
- Do not introduce out-of-syllabus or unrelated subject matter.

**MARKS RULE — CRITICAL**:
- Each complete question is worth exactly {marks} marks.
- Do NOT add sub-parts (i), (ii) with their own separate marks.
- Do NOT nest marks inside sub-questions. Show marks ONLY once per complete question at the end: **({marks} marks)**
- The total marks visible per question must equal exactly {marks} — no more, no less.

**OUTPUT FORMAT — CRITICAL**:
- Output PLAIN TEXT only. Do NOT return JSON, objects, arrays, or any code blocks.
- Number questions clearly: 1., 2., 3.
- Show marks once at the end of each question: **({marks} marks)**
- Clean, professional printed examination paper layout. No colors. No fancy styling.

**CRITICAL TABLE RULES**:
- ❌ NEVER use "..." or ellipsis in tables (| ... | ... | is FORBIDDEN)
- ✅ Provide ONLY 4-5 complete rows (keep tables compact and horizontal)
- ✅ Use SHORT column headers to save space
- ✅ Example: | Men | 175.2 | not | ... | ... |

**CONTENT REQUIREMENTS**:
1. Follow the question type: MCQ, Short Answer, or Long Answer as specified
2. Cover the provided topics systematically
3. Professional academic language and terminology
4. For MCQs: Provide 4 well-crafted options (A, B, C, D)
5. For data-based questions: Present data in clean markdown tables only when genuinely needed
6. Questions should test comprehension, analysis, and application
7. University examination standard difficulty
8. DO NOT provide answers, hints, marking scheme, or solution steps
"""
            
            try:
                response = client.chat.completions.create(
                    model=model_name,
                    messages=[{"role": "user", "content": prompt}],
                    temperature=0.7,
                    max_tokens=1500
                )
                
                # Parse JSON response and convert to markdown
                raw_response = response.choices[0].message.content.strip()

                try:
                    # Prefer robust extraction for mixed text+JSON model responses.
                    payload = _extract_best_json_payload(raw_response)
                    formatted_content = ''

                    if payload is not None:
                        # Force question-only output even if model adds answer keys.
                        if isinstance(payload, dict) and isinstance(payload.get('subquestions'), list):
                            for subq in payload.get('subquestions', []):
                                if isinstance(subq.get('text'), str):
                                    subq['text'] = _strip_answer_content(subq['text'])
                                if not pyq_use_tables:
                                    subq['has_table'] = False
                                    subq['table'] = None
                                for subpart in subq.get('subparts', []) or []:
                                    if isinstance(subpart.get('text'), str):
                                        subpart['text'] = _strip_answer_content(subpart['text'])

                        formatted_content = _format_payload_as_question_text(
                            payload,
                            section_name=section_name,
                            total_marks=marks,
                        )

                    if not formatted_content:
                        formatted_content = _normalize_generated_text(raw_response, pyq_use_tables)

                    if formatted_content:
                        final_questions.append(formatted_content)
                    else:
                        final_questions.append(f"## {section_name}\n[Could not parse question content]\n")
                except Exception as je:
                    print(f"JSON Parse Error for {section_name}: {je}")
                    cleaned = _normalize_generated_text(raw_response, pyq_use_tables)
                    if cleaned:
                        final_questions.append(cleaned)
                    else:
                        final_questions.append(f"## {section_name}\n[Could not parse question content]\n")
                    
            except Exception as e:
                final_questions.append(f"## {section_name}\n[Error: {e}]\n")
                
        return "\n\n".join(final_questions)

    # MODE 2: Default Allocation (Original)
    for topic, count in allocation.items():
        if count > 0:
            prompt = f"""
            Generate {count} new exam questions for topic: {topic}

            Rules:
            - Avoid repeating past patterns
            - Create new structure
            - Maintain academic difficulty
            - Professional formatting
            - Include marks for each question
            - Do not include answers or solution steps
            """

            try:
                response = client.chat.completions.create(
                    model=model_name,
                    messages=[{"role": "user", "content": prompt}],
                    temperature=0.7,
                    max_tokens=800
                )
                raw_topic_output = response.choices[0].message.content
                payload = _extract_best_json_payload(raw_topic_output)
                if payload is not None:
                    cleaned_topic_output = _format_payload_as_question_text(
                        payload,
                        section_name=f"Topic: {topic}",
                        total_marks=10,
                    )
                else:
                    cleaned_topic_output = _normalize_generated_text(raw_topic_output, pyq_use_tables)

                final_questions.append(f"## Topic: {topic}\n" + cleaned_topic_output)
            except Exception as e:
                final_questions.append(f"## Topic: {topic}\n[Error generating questions: {e}]")

    return "\n\n".join(final_questions)
