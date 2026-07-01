import os
import json
import base64
from groq import Groq

# Initialize Groq Client
GROQ_API_KEY = os.getenv("GROQ_API_KEY")
client = Groq(api_key=GROQ_API_KEY) if GROQ_API_KEY else None

BLOOM_COLORS = {
    "Remember": "#3182bd",   # Blue
    "Understand": "#31a354", # Green
    "Apply": "#fdd0a2",      # Light Orange
    "Analyze": "#fb6a4a",    # Orange
    "Evaluate": "#de2d26",   # Red
    "Create": "#756bb1"      # Purple
}

def generate_knowledge_graph(syllabus_text):
    """
    Uses Llama 4 Scout to extract a 3D Knowledge Graph from the syllabus.
    Classifies concepts into Bloom's Taxonomy levels.
    """
    if not client:
        return {"error": "Groq API Key not configured."}

    prompt = f"""
    Analyze the following syllabus and generate a HIGH-DENSITY 3D Knowledge Graph in JSON format.
    You are an expert pedagogical architect (acting as BloomBERT).
    
    1. EXTRACT ALL CORE TOPICS AND SUB-TOPICS. Be granular (aim for 15-30 nodes).
    2. ASSIGN Bloom's Taxonomy levels (Remember, Understand, Apply, Analyze, Evaluate, Create).
    3. GENERATE A MULTI-TYPE LINK MESH:
       - Hierarchical: Connect Units to their Sub-topics.
       - Sequential: Connect topics in the logical order of teaching.
       - Prerequisite: Connect concepts that depend on each other.
    4. VARIABLE NODE MASS (val):
       - Unit Headers: val = 10 (Large)
       - Major Concepts: val = 5 (Medium)
       - Detail Items: val = 2 (Small)
    
    Return ONLY a JSON object with this exact structure:
    {{
      "nodes": [
        {{ "id": "UniqueShortID", "name": "Concept Name", "val": 10, "bloom": "Level", "color": "HexColor" }}
      ],
      "links": [
        {{ "source": "SourceID", "target": "TargetID" }}
      ]
    }}

    BLOOM COLOR MAP:
    - Remember: #3182bd (Blue)
    - Understand: #31a354 (Green)
    - Apply: #fdd0a2 (Gold)
    - Analyze: #fb6a4a (Orange)
    - Evaluate: #de2d26 (Red)
    - Create: #756bb1 (Purple)

    SYLLABUS TEXT:
    {syllabus_text}
    """

    try:
        response = client.chat.completions.create(
            model="meta-llama/llama-4-scout-17b-16e-instruct",
            messages=[
                {"role": "system", "content": "You are a specialized Knowledge Graph Architect and Bloom's Taxonomy expert. You output ONLY valid JSON."},
                {"role": "user", "content": prompt}
            ],
            response_format={"type": "json_object"},
            temperature=0.2
        )
        
        graph_data = json.loads(response.choices[0].message.content)
        return graph_data
    except Exception as e:
        print(f"Graph Generation Error: {e}")
        return {"error": str(e)}
