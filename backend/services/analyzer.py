import re
import os
import json
import base64
import io
from collections import defaultdict
from langchain_community.document_loaders import PyPDFLoader
from groq import Groq
from PIL import Image
from pdf2image import convert_from_path
try:
    import fitz  # PyMuPDF fallback for OCR rendering
except Exception:
    fitz = None

# Initialize Groq Client for Cloud OCR
# Model: llama-3.2-11b-vision-preview is excellent for fast OCR
GROQ_CLIENT = None
GROQ_API_KEY = os.getenv("GROQ_API_KEY")
if GROQ_API_KEY:
    GROQ_CLIENT = Groq(api_key=GROQ_API_KEY)

def extract_text_from_image(file_path):
    """
    Extracts text from an image file using Groq Cloud Vision (Llama 3.2 Vision).
    """
    if not GROQ_CLIENT:
        return "[Error: Groq API Key not configured. OCR requires a valid GROQ_API_KEY in .env]"

    try:
        # Load and encode image
        with Image.open(file_path) as img:
            # Convert to RGB if necessary
            if img.mode != 'RGB':
                img = img.convert('RGB')
            
            # Save to buffer
            buffered = io.BytesIO()
            img.save(buffered, format="JPEG")
            img_str = base64.b64encode(buffered.getvalue()).decode()
            img_data_uri = f"data:image/jpeg;base64,{img_str}"

        # Call Groq Vision model (Llama 4 Scout 17B) - Elite multimodal MoE model
        response = GROQ_CLIENT.chat.completions.create(
            model="meta-llama/llama-4-scout-17b-16e-instruct",
            messages=[
                {
                    "role": "user",
                    "content": [
                        {"type": "text", "text": "Extract all text from this image exactly as it appears. Do not add any commentary or extra information. Just the extracted text."},
                        {"type": "image_url", "image_url": {"url": img_data_uri}}
                    ]
                }
            ],
            max_tokens=2048,
            temperature=0.1
        )
        
        extracted_text = response.choices[0].message.content
        return extracted_text.strip()
    except Exception as e:
        return f"[Cloud OCR Error: {str(e)}]"


def _extract_text_from_pdf_standard(file_path):
    """Extract text using PDF parser only (no OCR)."""
    loader = PyPDFLoader(file_path)
    pages = loader.load()
    return "\n".join([p.page_content for p in pages])


def _extract_text_from_pdf_via_ocr(file_path):
    """Convert PDF pages to images and run OCR on each page.

    Primary: pdf2image (requires Poppler)
    Fallback: PyMuPDF page rendering (no Poppler required)
    """
    images = []
    try:
        try:
            images = convert_from_path(file_path, dpi=300)
        except Exception as e:
            err_msg = str(e).lower()
            if 'poppler' in err_msg or 'unable to get page count' in err_msg:
                if fitz is None:
                    raise Exception(
                        "PDF OCR requires Poppler or PyMuPDF. "
                        "Install Poppler and add it to PATH, or install pymupdf."
                    )

                print("Poppler not available. Falling back to PyMuPDF OCR rendering...")
                doc = fitz.open(file_path)
                try:
                    text_parts = []
                    for i, page in enumerate(doc):
                        print(f"OCR page {i + 1}/{len(doc)}")
                        pix = page.get_pixmap(matrix=fitz.Matrix(2, 2), alpha=False)
                        mode = "RGB" if pix.n >= 3 else "L"
                        img = Image.frombytes(mode, [pix.width, pix.height], pix.samples)
                        
                        # Use cloud OCR for each page
                        # For PDF pages, we save to a temporary buffer
                        buffered = io.BytesIO()
                        img.save(buffered, format="JPEG")
                        img_str = base64.b64encode(buffered.getvalue()).decode()
                        img_data_uri = f"data:image/jpeg;base64,{img_str}"

                        response = GROQ_CLIENT.chat.completions.create(
                            model="meta-llama/llama-4-scout-17b-16e-instruct",
                            messages=[
                                {
                                    "role": "user",
                                    "content": [
                                        {"type": "text", "text": "Extract all text from this document page image exactly as it appears."},
                                        {"type": "image_url", "image_url": {"url": img_data_uri}}
                                    ]
                                }
                            ],
                            max_tokens=2048
                        )
                        page_text = response.choices[0].message.content
                        text_parts.append(page_text)
                        img.close()
                    return "\n\n".join(text_parts).strip()
                finally:
                    doc.close()
            raise

        text_parts = []
        for i, image in enumerate(images):
            print(f"OCR page {i + 1}/{len(images)}")
            
            # Save to buffer
            buffered = io.BytesIO()
            # Ensure RGB
            if image.mode != 'RGB':
                image = image.convert('RGB')
            image.save(buffered, format="JPEG")
            img_str = base64.b64encode(buffered.getvalue()).decode()
            img_data_uri = f"data:image/jpeg;base64,{img_str}"

            response = GROQ_CLIENT.chat.completions.create(
                model="meta-llama/llama-4-scout-17b-16e-instruct",
                messages=[
                    {
                        "role": "user",
                        "content": [
                            {"type": "text", "text": "Extract all text from this document page image exactly as it appears."},
                            {"type": "image_url", "image_url": {"url": img_data_uri}}
                        ]
                    }
                ],
                max_tokens=2048
            )
            page_text = response.choices[0].message.content
            text_parts.append(page_text)
            image.close()
        return "\n\n".join(text_parts).strip()
    finally:
        for img in images:
            try:
                img.close()
            except Exception:
                pass

def extract_text_from_pdf_with_ocr(file_path):
    """
    Backward-compatible wrapper: auto-detects scanned PDFs and uses OCR fallback.
    """
    try:
        return extract_text_from_pdf(file_path)
    except Exception as e:
        raise Exception(f"Error extracting text from PDF with OCR: {str(e)}")

def parse_and_clean_syllabus(raw_text, api_key=None):
    """
    Parses raw syllabus text to extract Topic -> Hours mapping.
    Uses Groq LLM as the primary parser for robust extraction from any syllabus format.
    Falls back to pattern-based parsing if no API key is provided or LLM fails.
    """
    # 1. Groq-based parsing (primary)
    # Uses llama-3.1-8b-instant for low-latency responses in the backend API context.
    if api_key:
        try:
            client = Groq(api_key=api_key)
            prompt = f"""You are a precise data extraction assistant. Analyze the following syllabus text and extract all module/unit names and their teaching hours.

Syllabus Text:
{raw_text[:20000]}

Instructions:
1. Identify all modules, units, or topics along with their allocated teaching hours.
2. Look for patterns like "Module 1: Topic Name (10 Hours)", "Unit 3 ... 8 Hrs", or tables with topics and hours.
3. **IMPORTANT**: If you see hierarchical numbering (like 1.1, 1.2 under Module 1), group them together as ONE topic with the parent module name. Do NOT treat sub-topics as separate entries.
   - Example: "Module 1: Introduction to Data Structures" with sub-topics 1.1, 1.2, 1.3 should be ONE entry: "Introduction to Data Structures"
   - Ignore decimal sub-numbering (1.1, 2.3, etc.) and use only the main module/unit names
4. If hours are not explicitly mentioned, estimate based on content length or marks distribution. Assign an integer (e.g., 5, 10).
5. Ignore trivial sections like "References", "Outcomes", "Textbooks", or "Prerequisites".
6. Return ONLY valid JSON with no markdown formatting, no code blocks, and no explanation.

Output format:
{{"Module/Topic Name": integer_hours}}
Example: {{"Introduction to Data Structures": 8, "Sorting Algorithms": 12, "Graph Theory": 10}}"""

            response = client.chat.completions.create(
                model="llama-3.1-8b-instant",
                messages=[{"role": "user", "content": prompt}],
                temperature=0,
                max_tokens=1500,
                response_format={"type": "json_object"}
            )
            content = response.choices[0].message.content.strip()
            topics = json.loads(content)
            # Validate: ensure values are positive numbers and keys are non-empty strings
            rejected = {k: v for k, v in topics.items() if not (k and isinstance(v, (int, float)) and v > 0)}
            if rejected:
                print(f"Groq syllabus parsing: skipped invalid entries: {rejected}")
            topics = {k: int(v) for k, v in topics.items() if k and isinstance(v, (int, float)) and v > 0}
            if topics:
                return topics
        except Exception as e:
            print(f"Groq syllabus parsing failed: {e}. Falling back to pattern-based parsing.")

    # 2. Pattern-based fallback (improved to handle hierarchical structure)
    topics = {}
    lines = [line.strip() for line in raw_text.split("\n") if line.strip()]
    
    current_module = None
    current_hours = 0
    
    for i in range(len(lines)):
        line = lines[i]
        
        # Check for module number (e.g., "1", "2", "Module 1", "Unit 2")
        module_match = re.match(r'^(Module\s*)?(\d+)\.?\s*:?\s*(.+)?$', line, re.IGNORECASE)
        
        if module_match:
            # Found a main module heading
            module_num = module_match.group(2)
            module_name = module_match.group(3) if module_match.group(3) else None
            
            # Look ahead for topic name and hours
            if i + 1 < len(lines):
                next_line = lines[i + 1]
                
                # Check if next line is hours
                if next_line.isdigit():
                    hours = int(next_line)
                    if module_name and len(module_name) > 3:
                        topics[module_name.strip()] = hours
                        current_module = module_name.strip()
                        current_hours = hours
                elif i + 2 < len(lines) and lines[i + 2].isdigit():
                    # Topic name is on next line, hours on line after
                    topic = next_line
                    hours = int(lines[i + 2])
                    if len(topic) > 3 and 2 <= hours <= 20:
                        topics[topic.strip()] = hours
                        current_module = topic.strip()
                        current_hours = hours
        
        # Skip sub-topic numbering (1.1, 1.2, 2.1, etc.) - these belong to parent module
        elif re.match(r'^\d+\.\d+', line):
            # This is a sub-topic, ignore it
            continue
    
    return topics

def extract_text_from_pdf(file_path):
    """
    Extract text from PDF with OCR fallback for scanned/image-based papers.
    This is used across syllabus/reference/PYQ/header flows.
    """
    try:
        standard_text = _extract_text_from_pdf_standard(file_path)
        # If parser extracted meaningful body text, prefer it (faster and cleaner).
        if standard_text and len(standard_text.strip()) > 120:
            return standard_text
    except Exception as parse_err:
        print(f"Standard PDF parsing failed for {file_path}: {parse_err}")

    print(f"Falling back to OCR for PDF: {file_path}")
    ocr_text = _extract_text_from_pdf_via_ocr(file_path)
    if not ocr_text:
        raise Exception("Could not extract text from PDF using parser or OCR.")
    return ocr_text

def compute_priority_scores(syllabus_topics, frequency_dict):
    if not syllabus_topics:
        return {}
        
    max_hours = max(syllabus_topics.values())
    max_freq = max(frequency_dict.values()) if frequency_dict else 1

    priority_scores = {}

    for topic in syllabus_topics:
        H_norm = syllabus_topics[topic] / max_hours
        F_norm = frequency_dict.get(topic, 0) / max_freq
        priority = 0.6 * H_norm + 0.4 * F_norm
        priority_scores[topic] = round(priority, 3)

    return priority_scores

def calculate_allocation(priority_scores, total_questions=10):
    total_priority = sum(priority_scores.values())
    allocation = {}
    if total_priority == 0:
        return {k: 1 for k in priority_scores} # Fallback
        
    for topic, score in priority_scores.items():
        # Ensure at least 1 question if score is decent, else proportional
        count = int((score / total_priority) * total_questions)
        allocation[topic] = max(1, count) if score > 0.1 else 0
        
    return allocation


def infer_table_preference_from_pyqs(pyq_texts):
    """
    Infer whether generated papers should include tables based on PYQ style.
    Returns tuple: (use_tables: bool, table_density: float)
    """
    if not pyq_texts:
        return False, 0.0

    total_lines = 0
    table_like_lines = 0

    for text in pyq_texts:
        lines = [ln.strip() for ln in text.splitlines() if ln.strip()]
        total_lines += len(lines)

        for ln in lines:
            pipe_count = ln.count('|')
            has_tab = '\t' in ln
            tabular_tokens = bool(re.search(r'\b(table|tabulation|dataset|observation|marks\s*distribution)\b', ln, re.IGNORECASE))

            if pipe_count >= 2 or has_tab or tabular_tokens:
                table_like_lines += 1

    if total_lines == 0:
        return False, 0.0

    density = round(table_like_lines / total_lines, 4)
    # Keep threshold conservative so theory-heavy papers do not get forced tables.
    use_tables = density >= 0.03
    return use_tables, density

def analyze_syllabus_and_pyqs(syllabus_text, pyq_paths, api_key, reference_text=None):
    client = Groq(api_key=api_key)
    
    # 1. Parse Syllabus
    syllabus_topics = parse_and_clean_syllabus(syllabus_text, api_key=api_key)
    if not syllabus_topics:
        raise ValueError("Could not parse syllabus. Please ensure the syllabus contains module/topic names and teaching hours.")

    # 2. Analyze PYQs
    frequency = defaultdict(int)
    pyq_texts = []
    
    for pdf_path in pyq_paths:
        pyq_text = extract_text_from_pdf(pdf_path)
        pyq_texts.append(pyq_text)
        # Naive splitting by '?'
        questions = pyq_text.split("?")
        
        topic_list_str = ", ".join(syllabus_topics.keys())
        
        # Batch processing would be better but keeping it simple per logic
        # We will process a subset to save time/tokens if needed, or all.
        # Let's process valid looking questions.
        
        for q in questions:
            if len(q.strip()) > 30:
                prompt = f"""
                Classify the following question into one of these topics:
                {topic_list_str}

                Question:
                {q}

                Respond ONLY with the exact topic name from the list.
                """
                
                try:
                    response = client.chat.completions.create(
                        model="llama-3.1-8b-instant",
                        messages=[{"role": "user", "content": prompt}],
                        temperature=0,
                        max_tokens=60
                    )
                    topic = response.choices[0].message.content.strip()
                    
                    # Fuzzy match or direct check
                    # We'll check if the returned string contains a topic key
                    matched = False
                    for t in syllabus_topics:
                        if t.lower() in topic.lower():
                            frequency[t] += 1
                            matched = True
                            break
                except Exception as e:
                    print(f"Error classifying question: {e}")
                    continue

    # 3. Compute Priority
    priority_scores = compute_priority_scores(syllabus_topics, frequency)

    # 3.5 Infer table preference from PYQ style
    use_tables, table_density = infer_table_preference_from_pyqs(pyq_texts)
    
    # 4. Pattern Extraction (if reference provided)
    paper_pattern = None
    if reference_text:
        paper_pattern = extract_paper_pattern(reference_text, api_key)

    # 5. Header Extraction (from first PYQ)
    extracted_header = None
    if pyq_paths:
        try:
            first_pyq_text = extract_text_from_pdf(pyq_paths[0])
            extracted_header = extract_header_info(first_pyq_text, api_key)
        except Exception as e:
            print(f"Failed to extract header from PYQ: {e}")

    # 6. Allocation
    # If pattern exists, allocation might be different (section based), 
    # but for now we still return default_allocation for the frontend visualization
    default_allocation = calculate_allocation(priority_scores)

    return {
        "syllabus_topics": syllabus_topics,
        "frequency": frequency,
        "priority_scores": priority_scores,
        "default_allocation": default_allocation,
        "pyq_use_tables": use_tables,
        "pyq_table_density": table_density,
        "paper_pattern": paper_pattern,
        "extracted_header": extracted_header,
        "syllabus_text": syllabus_text,
        "pyq_texts": pyq_texts
    }

def extract_paper_pattern(text, api_key):
    """
    Uses LLM to deduce the exam pattern from a reference paper text.
    """
    client = Groq(api_key=api_key)
    prompt = f"""
    Analyze the following exam paper text and extract the **Structure/Pattern**.
    
    **Text:**
    {text[:20000]}
    
    **Goal:**
    Identify the Sections, their Marks, and Question Types.
    
    **Output Format (JSON ONLY):**
    {{
        "Section A": {{
            "description": "Short Notes (Any 3 out of 5)",
            "marks_per_question": 5,
            "questions_to_attempt": 3,
            "total_questions": 5,
            "subquestions_per_item": 1
        }},
        "Q1": {{
            "description": "Two sub-questions (a & b) of 10 marks each",
            "marks_per_question": 20,
            "questions_to_attempt": 1,
            "total_questions": 1,
            "subquestions_per_item": 2
        }}
    }}
    
    **CRITICAL RULES:**
    1. Look for options like "Attempt any 3", "Compulsory", "Internal Choice".
    2. 'questions_to_attempt' MUST be <= 'total_questions'.
    3. If a section has internal "OR" choices (e.g. Q1 a OR b), count that as 1 question to attempt.
    4. MUST provide **subquestions_per_item**: The number of actual distinct questions to generate under one main number (e.g. Q1 a & b = 2).
    5. Return ONLY VALID JSON.
    """
    
    try:
        response = client.chat.completions.create(
            model="llama-3.1-8b-instant",
            messages=[{"role": "user", "content": prompt}],
            temperature=0,
            max_tokens=1500,
            response_format={"type": "json_object"}
        )

        return json.loads(response.choices[0].message.content)
    except Exception as e:
        print(f"Pattern Extraction Failed: {e}")
        return None

def extract_header_info(text, api_key):
    """
    Extracts the exam header information from the text.
    """
    client = Groq(api_key=api_key)
    prompt = f"""
    Extract the **Exam Header Information** from the following text (first page of a question paper).
    
    **Text:**
    {text[:2000]}
    
    **Goal:**
    Return a clean, formatted 3-4 line header block containing:
    - College/University Name
    - Department (if any)
    - Exam Name (e.g. Mid Term, Semester V)
    - Session/Year
    
    **Format:** 
    Just the text, plain and simple, centered-style (no markdown alignment syntax).
    If you can't find specific details, just return what looks like the header.
    """
    
    try:
        response = client.chat.completions.create(
            model="llama-3.1-8b-instant",
            messages=[{"role": "user", "content": prompt}],
            temperature=0.1,
            max_tokens=200
        )
        return response.choices[0].message.content.strip()
    except Exception as e:
        print(f"Header Extraction Failed: {e}")
        return None
