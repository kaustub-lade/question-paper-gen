import json
from groq import Groq

def generate_chapter_slides(chapter_name, syllabus_context, api_key, reference_text=None):
    """
    Uses Groq to generate a MASTER Presentation Deck (10-15 slides).
    If reference_text is provided (e.g. from the 'Module 1 QA' PDF), 
    it is used as the primary Ground Truth for all technical points and definitions.
    """
    client = Groq(api_key=api_key)

    ref_instruction = ""
    if reference_text:
        ref_instruction = f"""
        PRIMARY SOURCE (GROUND TRUTH STUDY MATERIAL): 
        {reference_text[:12000]} 

        INSTRUCTION: Focus on the specific questions and answers in this text. 
        Extract the 'Points to Remember' and technical justifications. 
        Ensure you include the exact definitions and step-by-step logic from this material.
        """

    prompt = f"""
    You are a professional technical presenter and pedagogical expert. 
    Generate a COMPLETE master presentation deck for the unit: "{chapter_name}".
    Syllabus context: {syllabus_context}

    {ref_instruction}

    Your goal is to identify ALL key concepts and exam-oriented Q&As for "{chapter_name}".
    The deck must contain between 10 to 15 slides. 

    Each slide must follow this strict JSON format:
    {{
      "slides": [
        {{
          "id": 1,
          "type": "title",
          "title": "Professional Chapter Title",
          "subtitle": "Chapter Overview and Objectives",
          "content": "A high-depth introduction covering the significance of this unit.",
          "speaker_notes": "Opening hook and roadmap.",
          "meta": "Introduction"
        }},
        {{
          "id": 2,
          "type": "theory",
          "title": "Sub-topic Name",
          "content": "A LONG, detailed multi-paragraph block of technical theory (300+ words). Use exact points from the study material.",
          "key_definitions": ["Definition 1", "Definition 2"],
          "visual_logic": "Detailed description of a technical diagram or architecture.",
          "meta": "Core Concept"
        }},
        {{
          "id": 3,
          "type": "qa",
          "title": "Exam-Oriented Question",
          "content": "Provide a detailed, step-by-step technical answer as found in the Q&A material.",
          "speaker_notes": "Focus on these specific points for the exam.",
          "meta": "Critical Q&A"
        }}
      ]
    }}

    IMPORTANT: 
    - Output must be a RAW JSON object.
    - NO markdown code blocks.
    - DO NOT use shallow bullet points for 'content'; use DEEP technical prose.
    - Ensure every slide is informative enough for a 5-minute lecture.
    """

    try:
        chat_completion = client.chat.completions.create(
            messages=[
                {"role": "system", "content": "You are a professional pedagogical master deck generator outputting raw JSON."},
                {"role": "user", "content": prompt}
            ],
            model="llama-3.3-70b-versatile",
            response_format={"type": "json_object"}
        )
        
        content = chat_completion.choices[0].message.content
        data = json.loads(content)
        
        if isinstance(data, dict):
            if "slides" in data: return data["slides"]
            if "deck" in data: return data["deck"]
            for val in data.values():
                if isinstance(val, list): return val

        return data if isinstance(data, list) else []
    except Exception as e:
        print(f"Error generating Master Deck with Groq: {e}")
        return []
