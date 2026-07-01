from flask import Flask, request, jsonify, send_file
from flask_cors import CORS
import os
import io
import tempfile
import time
import uuid
import json
from datetime import datetime
from werkzeug.utils import secure_filename
from dotenv import load_dotenv

# Load environment variables from .env file FIRST
load_dotenv()

from services.analyzer import (
    analyze_syllabus_and_pyqs, 
    extract_text_from_pdf,
    extract_text_from_image,
    extract_text_from_pdf_with_ocr
)
from services.generator import generate_paper_content
from services.pdf_maker import create_pdf, create_session_plan_pdf
from services.classroom_sim import optimize_teaching_pattern
from services.ppt_maker import (
    create_ppt_from_analysis, 
    create_preview_frames_from_analysis,
    create_curriculum_ppt
)
from services.chat_agent import ChatAgent
from services.knowledge_graph import generate_knowledge_graph
from services.nlp_generator import generate_nlp_paper
from services.slides_service import generate_chapter_slides

chat_agent = ChatAgent()

# --- CONFIGURATION ---
GEMINI_API_KEY = os.getenv("GEMINI_API_KEY") or os.getenv("GOOGLE_API_KEY")
GROQ_API_KEY = os.getenv("GROQ_API_KEY")
NOTEBOOKS_DIR = os.path.join(os.path.dirname(__file__), 'notebooks')
os.makedirs(NOTEBOOKS_DIR, exist_ok=True)

app = Flask(__name__)
CORS(app)  # Enable CORS for all routes

@app.route('/api/extract-text', methods=['POST'])
def extract_text():
    """
    Endpoint to extract text from an uploaded image or PDF using OCR.
    Returns the extracted text for preview/editing before analysis.
    """
    temp_path = None
    try:
        file = request.files.get('file')
        if not file or not file.filename:
            return jsonify({"error": "No file provided"}), 400
        
        filename = secure_filename(file.filename)
        file_ext = filename.lower().split('.')[-1]
        
        # Create unique filename to avoid conflicts
        unique_filename = f"{uuid.uuid4().hex}_{filename}"
        temp_path = os.path.abspath(os.path.join(tempfile.gettempdir(), unique_filename))
        
        # Save file and ensure it's written
        file.save(temp_path)
        file.stream.close()  # Explicitly close the stream
        time.sleep(0.1)  # Brief delay to ensure file is fully written on Windows
        
        # Extract text based on file type
        if file_ext in ['png', 'jpg', 'jpeg', 'bmp', 'tiff', 'gif']:
            extracted_text = extract_text_from_image(temp_path)
        elif file_ext == 'pdf':
            extracted_text = extract_text_from_pdf_with_ocr(temp_path)
        else:
            return jsonify({"error": f"Unsupported file format: {file_ext}"}), 400
        
        return jsonify({
            "text": extracted_text,
            "filename": filename
        })
    except PermissionError as e:
        return jsonify({"error": f"File access error. Please try again: {str(e)}"}), 500
    except Exception as e:
        return jsonify({"error": str(e)}), 500
    finally:
        # Clean up temp file with retry logic for Windows
        if temp_path and os.path.exists(temp_path):
            for attempt in range(3):
                try:
                    time.sleep(0.1 * attempt)  # Increasing delay
                    os.remove(temp_path)
                    break
                except PermissionError:
                    if attempt == 2:  # Last attempt
                        print(f"Warning: Could not delete temp file {temp_path}")
                    continue

@app.route('/api/analyze', methods=['POST'])
def analyze():
    try:
        data = request.form
        syllabus_text = data.get('syllabus_text')
        # Use provided key or fallback to hardcoded key
        api_key = data.get('api_key') or GROQ_API_KEY
        
        # Handle syllabus file upload (image or PDF)
        syllabus_file = request.files.get('syllabus_file')
        if syllabus_file and syllabus_file.filename:
            filename = secure_filename(syllabus_file.filename)
            file_ext = filename.lower().split('.')[-1]
            unique_filename = f"{uuid.uuid4().hex}_{filename}"
            syllabus_path = os.path.abspath(os.path.join(tempfile.gettempdir(), unique_filename))
            
            syllabus_file.save(syllabus_path)
            syllabus_file.stream.close()
            time.sleep(0.1)
            
            try:
                # Extract text based on file type
                if file_ext in ['png', 'jpg', 'jpeg', 'bmp', 'tiff', 'gif']:
                    syllabus_text = extract_text_from_image(syllabus_path)
                elif file_ext == 'pdf':
                    syllabus_text = extract_text_from_pdf_with_ocr(syllabus_path)
                else:
                    return jsonify({"error": f"Unsupported file format: {file_ext}"}), 400
            finally:
                if os.path.exists(syllabus_path):
                    for attempt in range(3):
                        try:
                            time.sleep(0.1 * attempt)
                            os.remove(syllabus_path)
                            break
                        except PermissionError:
                            if attempt == 2:
                                print(f"Warning: Could not delete temp file {syllabus_path}")
                            continue
        
        if not syllabus_text or not api_key:
            return jsonify({"error": "Missing syllabus text or API key"}), 400
        
        pyq_files = request.files.getlist('pyq_files')
        reference_file = request.files.get('reference_file') # New input
        
        # Save PYQs temporarily
        temp_pyq_paths = []
        if pyq_files:
            for file in pyq_files:
                if file.filename:
                    filename = secure_filename(file.filename)
                    # Use abspath to avoid potential issues with relative paths or mixed slashes
                    temp_path = os.path.abspath(os.path.join(tempfile.gettempdir(), filename))
                    file.save(temp_path)
                    temp_pyq_paths.append(temp_path)
        
        # Handle Reference File
        reference_text = None
        if reference_file and reference_file.filename:
            filename = secure_filename(reference_file.filename)
            ref_path = os.path.abspath(os.path.join(tempfile.gettempdir(), filename))
            reference_file.save(ref_path)
            try:
                reference_text = extract_text_from_pdf(ref_path)
            finally:
                if os.path.exists(ref_path):
                    os.remove(ref_path)

        # Analyze
        result = analyze_syllabus_and_pyqs(syllabus_text, temp_pyq_paths, api_key, reference_text)
        
        # Cleanup temp files
        for path in temp_pyq_paths:
            try:
                if os.path.exists(path):
                    os.remove(path)
            except:
                pass
                
        return jsonify(result)

    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route('/api/generate', methods=['POST'])
def generate():
    try:
        data = request.json
        api_key = data.get('api_key') or GROQ_API_KEY
        allocation = data.get('allocation')
        # Optional params
        paper_pattern = data.get('paper_pattern')
        priority_scores = data.get('priority_scores')
        difficulty = data.get('difficulty', 'medium')
        question_type = data.get('question_type', 50)
        pyq_use_tables = data.get('pyq_use_tables', False)
        
        # New mode: local_nlp vs llm
        mode = data.get('mode', 'llm')
        notebook_id = data.get('notebook_id')
        
        if mode == 'local_nlp' and notebook_id:
            # Load Graph and PYQs from the notebook storage
            nb_path = os.path.join(NOTEBOOKS_DIR, f"{notebook_id}.json")
            if os.path.exists(nb_path):
                with open(nb_path, 'r', encoding='utf-8') as f:
                    notebook = json.load(f)
                
                graph_data = notebook.get('knowledge_graph')
                pyq_texts = notebook.get('pyq_texts', [])
                
                if graph_data:
                    # Run the 100% Local NLP engine
                    nlp_paper_text = generate_nlp_paper(graph_data, pyq_texts, paper_pattern or {})
                    return jsonify({
                        "paper_text": nlp_paper_text, 
                        "papers": [{"index": 1, "model": "Local NLP Engine", "paper_text": nlp_paper_text}]
                    })

        if not api_key:
            return jsonify({"error": "Missing API key"}), 400

        # Generate 3 distinct papers using 3 different Groq models.
        model_names = [
            "llama-3.1-8b-instant",
            "llama-3.3-70b-versatile",
            "openai/gpt-oss-120b", # Using GPT OSS for multimodal reasoning
        ]
 
        papers = []
        for idx, model_name in enumerate(model_names, start=1):
            try:
                # Fallback to scout if original requested
                active_model = model_name
                if "llama-4-scout" in str(data.get('model_preference', '')):
                    active_model = "llama-4-scout-17b-16e-instruct"

                paper_text = generate_paper_content(
                    allocation,
                    api_key,
                    paper_pattern,
                    priority_scores,
                    difficulty,
                    question_type,
                    active_model,
                    pyq_use_tables,
                )
                papers.append({
                    "index": idx,
                    "model": model_name,
                    "paper_text": paper_text,
                })
            except Exception as model_err:
                papers.append({
                    "index": idx,
                    "model": model_name,
                    "paper_text": f"[Generation error with {model_name}: {model_err}]",
                })

        # Backward compatibility: keep paper_text as the first generated paper.
        first_paper = papers[0]["paper_text"] if papers else ""

        return jsonify({"paper_text": first_paper, "papers": papers})

    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route('/api/download-pdf', methods=['POST'])
def download_pdf():
    try:
        data = request.json
        text_content = data.get('text_content')
        college_name = data.get('college_name', 'COLLEGE OF ENGINEERING') # Default if empty
        college_name = data.get('college_name', 'COLLEGE OF ENGINEERING') # Default if empty
        header_image_data = data.get('header_image') # Base64 string
        header_text_raw = data.get('header_text_raw') # New input
        
        if not text_content:
            return jsonify({"error": "No content provided"}), 400
            
        # Refine Header if provided
        polished_header = None
        if header_text_raw:
            # Use the ChatAgent to perfect the header
             # We need a key for this agent interaction. Use global or from request.
            api_key = GROQ_API_KEY 
            polished_header = chat_agent.refine_header_text(header_text_raw, api_key)

        # Handle Header Image
        temp_img_path = None
        if header_image_data:
            import base64
            try:
                # Remove header if present (e.g., "data:image/png;base64,")
                if "," in header_image_data:
                    header_image_data = header_image_data.split(",")[1]
                
                img_bytes = base64.b64decode(header_image_data)
                temp_img_path = os.path.join(tempfile.gettempdir(), "header_logo.png")
                with open(temp_img_path, "wb") as f:
                    f.write(img_bytes)
            except Exception as e:
                print(f"Error decoding image: {e}")
                temp_img_path = None

        # Sanitize text for PDF (Remove emojis/Special Unicode that ReportLab can't handle)
        import re
        def remove_emojis(text):
            # Matches most emoji/special character ranges
            return re.sub(r'[^\x00-\x7F]+', '', text)
            
        clean_text = remove_emojis(text_content)
        clean_college = remove_emojis(college_name)
        clean_header = remove_emojis(polished_header) if polished_header else None

        pdf_bytes = create_pdf(clean_text, clean_college, header_image_path=temp_img_path, header_text=clean_header)
        
        # Cleanup Image
        if temp_img_path and os.path.exists(temp_img_path):
            os.remove(temp_img_path)
        
        # Save to temp file to send
        temp_pdf_path = os.path.join(tempfile.gettempdir(), "generated_paper.pdf")
        with open(temp_pdf_path, "wb") as f:
            f.write(pdf_bytes)
            
        return send_file(
            temp_pdf_path,
            as_attachment=True,
            download_name="question_paper.pdf",
            mimetype="application/pdf"
        )

    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route('/api/download-ppt', methods=['POST'])
def download_ppt():
    try:
        data = request.json or {}
        analysis_data = data.get('analysis_data', {})
        slide_count = data.get('slide_count', 8)
        deck_title = data.get('title', 'Knowledge Deck')

        if not analysis_data:
            return jsonify({"error": "No analysis data provided"}), 400

        ppt_bytes = create_ppt_from_analysis(
            analysis_data=analysis_data,
            slide_count=slide_count,
            title=deck_title,
        )

        temp_ppt_path = os.path.join(tempfile.gettempdir(), f"generated_knowledge_{uuid.uuid4().hex}.pptx")
        with open(temp_ppt_path, "wb") as f:
            f.write(ppt_bytes)

        return send_file(
            temp_ppt_path,
            as_attachment=True,
            download_name="knowledge_deck.pptx",
            mimetype="application/vnd.openxmlformats-officedocument.presentationml.presentation",
        )

    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route('/api/ppt-preview', methods=['POST'])
def ppt_preview():
    try:
        data = request.json or {}
        analysis_data = data.get('analysis_data', {})
        slide_count = data.get('slide_count', 8)
        deck_title = data.get('title', 'Knowledge Deck')

        if not analysis_data:
            return jsonify({"error": "No analysis data provided"}), 400

        preview_payload = create_preview_frames_from_analysis(
            analysis_data=analysis_data,
            slide_count=slide_count,
            title=deck_title,
        )

        return jsonify(preview_payload)

    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route('/api/chat', methods=['POST'])
def chat():
    try:
        data = request.json
        api_key = data.get('api_key') or GROQ_API_KEY
        message = data.get('message')
        context = data.get('context', {})
        
        if not api_key or not message:
            return jsonify({"error": "Missing API key or message"}), 400
            
        response = chat_agent.process_message(message, context, api_key)
        return jsonify(response)

    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route('/api/generate-slides', methods=['POST'])
def generate_slides_endpoint():
    try:
        data = request.json
        notebook_id = data.get('notebook_id')
        chapter_name = data.get('chapter_name')
        
        if not notebook_id or not chapter_name:
            return jsonify({"error": "Missing notebook_id or chapter_name"}), 400
            
        file_path = os.path.join(NOTEBOOKS_DIR, f"{notebook_id}.json")
        if not os.path.exists(file_path):
            return jsonify({"error": "Notebook not found"}), 404
            
        with open(file_path, 'r', encoding='utf-8') as f:
            notebook = json.load(f)
            
        analysis_data = notebook.get('analysisData', {})
        syllabus_text = analysis_data.get('syllabus_text', "")
        
        # Ingest Module 1 QA PDF if it exists and matches context
        reference_text = None
        if "1" in chapter_name or "Unit 1" in chapter_name:
            qa_path = os.path.join(os.path.dirname(__file__), 'QA', 'Module 1 qa.pdf')
            if os.path.exists(qa_path):
                from services.analyzer import extract_text_from_pdf
                try:
                    reference_text = extract_text_from_pdf(qa_path)
                except Exception as e:
                    print(f"Non-critical: Could not ingest QA PDF: {e}")

        slides = generate_chapter_slides(
            chapter_name=chapter_name,
            syllabus_context=syllabus_text,
            api_key=GROQ_API_KEY,
            reference_text=reference_text
        )
        
        return jsonify({"slides": slides})
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route('/api/simulate-classroom', methods=['POST'])
def simulate_classroom_endpoint():
    try:
        data = request.json
        notebook_id = data.get('notebook_id')
        
        if not notebook_id:
            return jsonify({"error": "Missing notebook_id"}), 400
            
        file_path = os.path.join(NOTEBOOKS_DIR, f"{notebook_id}.json")
        if not os.path.exists(file_path):
            return jsonify({"error": "Notebook not found"}), 404
            
        with open(file_path, 'r', encoding='utf-8') as f:
            notebook = json.load(f)
            
        analysis_data = notebook.get('analysisData', {})
        graph_data = notebook.get('knowledge_graph', {})
        
        best_sequence, timeline, strategy_name = optimize_teaching_pattern(graph_data, analysis_data)
        
        return jsonify({
            "best_sequence": best_sequence,
            "mastery_timeline": timeline,
            "strategy_name": strategy_name
        })
    except Exception as e:
        return jsonify({"error": str(e)}), 500
def generate_session_plan_endpoint():
    try:
        data = request.json
        notebook_id = data.get('notebook_id')
        topic_sequence = data.get('topic_sequence', [])
        college_name = data.get('college_name', 'COLLEGE OF ENGINEERING')
        
        if not notebook_id or not topic_sequence:
            return jsonify({"error": "Missing notebook_id or topic_sequence"}), 400
            
        file_path = os.path.join(NOTEBOOKS_DIR, f"{notebook_id}.json")
        if not os.path.exists(file_path):
            return jsonify({"error": "Notebook not found"}), 404
            
        with open(file_path, 'r', encoding='utf-8') as f:
            notebook = json.load(f)
            
        analysis_data = notebook.get('analysisData', {})
        graph_data = notebook.get('knowledge_graph', {})
        
        pdf_bytes = create_session_plan_pdf(
            topic_sequence=topic_sequence,
            analysis_data=analysis_data,
            graph_data=graph_data,
            college_name=college_name
        )
        
        return send_file(
            io.BytesIO(pdf_bytes),
            mimetype='application/pdf',
            as_attachment=True,
            download_name=f"Session_Plan_{notebook_id}.pdf"
        )
    except Exception as e:
        return jsonify({"error": str(e)}), 500

# --- NOTEBOOK MANAGEMENT ENDPOINTS ---

@app.route('/api/notebooks', methods=['GET'])
def list_notebooks():
    """List all saved analysis notebooks"""
    try:
        notebooks = []
        for filename in os.listdir(NOTEBOOKS_DIR):
            if filename.endswith('.json'):
                file_path = os.path.join(NOTEBOOKS_DIR, filename)
                with open(file_path, 'r', encoding='utf-8') as f:
                    notebook = json.load(f)
                    notebooks.append(notebook)
        
        # Sort by creation date (newest first)
        notebooks.sort(key=lambda x: x.get('created_at', ''), reverse=True)
        return jsonify({"notebooks": notebooks})
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route('/api/notebooks/<notebook_id>', methods=['GET'])
def get_notebook(notebook_id):
    """Get a specific notebook by ID"""
    try:
        file_path = os.path.join(NOTEBOOKS_DIR, f"{notebook_id}.json")
        if not os.path.exists(file_path):
            return jsonify({"error": "Notebook not found"}), 404
        
        with open(file_path, 'r', encoding='utf-8') as f:
            notebook = json.load(f)
        return jsonify(notebook)
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route('/api/notebooks', methods=['POST'])
def save_notebook():
    """Save or update a notebook"""
    try:
        data = request.json
        notebook_id = data.get('id') or str(uuid.uuid4())
        
        notebook = {
            'id': notebook_id,
            'title': data.get('title', 'Untitled Analysis'),
            'created_at': data.get('created_at', datetime.now().isoformat()),
            'updated_at': datetime.now().isoformat(),
            'api_key': data.get('api_key'),
            'analysis_data': data.get('analysis_data'),
            'pattern': data.get('pattern'),
            'syllabus_text': data.get('syllabus_text'),
            'pyq_count': data.get('pyq_count', 0),
            'topic_count': len(data.get('analysis_data', {}).get('syllabus_topics', [])),
            'topics': data.get('analysis_data', {}).get('syllabus_topics', [])
        }
        
        file_path = os.path.join(NOTEBOOKS_DIR, f"{notebook_id}.json")
        with open(file_path, 'w', encoding='utf-8') as f:
            json.dump(notebook, f, indent=2, ensure_ascii=False)
        
        return jsonify(notebook)
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route('/api/notebooks/<notebook_id>', methods=['DELETE'])
def delete_notebook(notebook_id):
    """Delete a notebook"""
    try:
        file_path = os.path.join(NOTEBOOKS_DIR, f"{notebook_id}.json")
        if not os.path.exists(file_path):
            return jsonify({"error": "Notebook not found"}), 404
        
        os.remove(file_path)
        return jsonify({"success": True})
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route('/api/knowledge-graph', methods=['POST'])
def get_knowledge_graph():
    """
    Endpoint to generate a 3D Knowledge Graph from syllabus text.
    Uses Llama 4 Scout for Bloom's Taxonomy classification.
    Caches results in the notebook JSON to avoid redundant API calls.
    """
    try:
        data = request.json
        syllabus_text = data.get('syllabus_text')
        notebook_id = data.get('notebook_id')
        force = data.get('force', False)
        
        if not syllabus_text:
            return jsonify({"error": "Missing syllabus text"}), 400
        
        notebook_path = None
        if notebook_id:
            notebook_path = os.path.join(NOTEBOOKS_DIR, f"{notebook_id}.json")
            if os.path.exists(notebook_path) and not force:
                with open(notebook_path, 'r', encoding='utf-8') as f:
                    notebook = json.load(f)
                    if 'knowledge_graph' in notebook:
                        # Return cached graph
                        return jsonify(notebook['knowledge_graph'])

        # Generate new graph if not cached
        graph_data = generate_knowledge_graph(syllabus_text)
        
        # Save to cache if possible
        if notebook_path and os.path.exists(notebook_path) and "error" not in graph_data:
            with open(notebook_path, 'r', encoding='utf-8') as f:
                notebook = json.load(f)
            notebook['knowledge_graph'] = graph_data
            with open(notebook_path, 'w', encoding='utf-8') as f:
                json.dump(notebook, f, indent=2)
                
        return jsonify(graph_data)
    except Exception as e:
        return jsonify({"error": str(e)}), 500

if __name__ == '__main__':
    port = int(os.environ.get("PORT", 5001))
    app.run(host="0.0.0.0", port=port, debug=True)
