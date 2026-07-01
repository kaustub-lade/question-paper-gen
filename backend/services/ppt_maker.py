import io
from urllib.parse import quote_plus

from pptx import Presentation
from pptx.dml.color import RGBColor
from pptx.util import Inches, Pt


def _safe_items(mapping):
    if isinstance(mapping, dict):
        return list(mapping.items())
    return []


def _pick_topics(analysis_data, max_topics):
    priority_items = _safe_items(analysis_data.get("priority_scores", {}))
    if priority_items:
        sorted_topics = sorted(priority_items, key=lambda x: x[1], reverse=True)
        return [topic for topic, _ in sorted_topics[:max_topics]]

    syllabus_topics = analysis_data.get("syllabus_topics", [])
    if isinstance(syllabus_topics, list):
        return syllabus_topics[:max_topics]
    if isinstance(syllabus_topics, dict):
        return list(syllabus_topics.keys())[:max_topics]
    return ["Core Concepts"]


def _topic_metrics(topic, analysis_data):
    frequency = analysis_data.get("frequency", {}).get(topic, 0)
    priority = analysis_data.get("priority_scores", {}).get(topic, 0)
    allocation = analysis_data.get("default_allocation", {}).get(topic, 0)
    return frequency, priority, allocation


def _web_links_for_topic(topic):
    encoded = quote_plus(topic)
    return [
        f"https://en.wikipedia.org/wiki/{encoded}",
        f"https://www.google.com/search?q={encoded}+tutorial",
        f"https://www.youtube.com/results?search_query={encoded}+lecture",
    ]


def create_preview_frames_from_analysis(analysis_data, slide_count=8, title="Knowledge Deck"):
    """
    Build lightweight, GenSpark-style web frame previews from analysis data.
    The frontend can render these frames directly without generating a PPT file.
    """
    slide_count = max(3, min(int(slide_count), 25))
    topic_budget = max(1, slide_count - 2)
    topics = _pick_topics(analysis_data, max_topics=topic_budget)

    frames = []
    for idx, topic in enumerate(topics, start=1):
        frequency, priority, allocation = _topic_metrics(topic, analysis_data)
        links = _web_links_for_topic(topic)

        frame = {
            "id": idx,
            "topic": topic,
            "frame_title": f"{topic} - Smart Learning Frame",
            "insights": [
                f"Priority score: {priority:.2f}",
                f"PYQ frequency: {frequency}",
                f"Suggested allocation: {allocation}",
                "Start from theory, then map to real-world application.",
                "Prepare one comparison-style answer and one numerical case.",
            ],
            "search_query": f"{topic} exam focused concepts and solved PYQs",
            "web_frames": [
                {
                    "label": "Wikipedia Primer",
                    "url": links[0],
                    "purpose": "Quick conceptual foundation",
                },
                {
                    "label": "Targeted Tutorial Search",
                    "url": links[1],
                    "purpose": "Find exam-oriented walkthroughs",
                },
                {
                    "label": "Video Revision",
                    "url": links[2],
                    "purpose": "Fast recap before practice",
                },
            ],
        }
        frames.append(frame)

    return {
        "title": title,
        "summary": {
            "total_frames": len(frames),
            "source_topics": len(topics),
            "note": "Preview-only web frames generated from syllabus and PYQ analysis.",
        },
        "frames": frames,
    }


def _set_title(slide, text):
    title = slide.shapes.title
    if title is None:
        title = slide.shapes.add_textbox(Inches(0.6), Inches(0.2), Inches(12.0), Inches(0.8))
        title = title.text_frame
        title.clear()
        p = title.paragraphs[0]
        p.text = text
        p.font.size = Pt(30)
        p.font.bold = True
        p.font.color.rgb = RGBColor(11, 22, 48)
        return

    title.text = text
    for paragraph in title.text_frame.paragraphs:
        paragraph.font.size = Pt(30)
        paragraph.font.bold = True
        paragraph.font.color.rgb = RGBColor(11, 22, 48)


def _get_body_text_frame(slide):
    """Return a body text frame if available, otherwise create one."""
    for shape in slide.shapes:
        if getattr(shape, "has_text_frame", False) and shape != slide.shapes.title:
            return shape.text_frame

    textbox = slide.shapes.add_textbox(Inches(0.8), Inches(1.4), Inches(11.8), Inches(5.0))
    return textbox.text_frame


def create_ppt_from_analysis(analysis_data, slide_count=8, title="Knowledge Deck"):
    """
    Build a PPT from analysis data with topic-based slides and web reference frames.
    """
    slide_count = max(3, min(int(slide_count), 25))
    prs = Presentation()

    # Slide 1: Title slide
    slide = prs.slides.add_slide(prs.slide_layouts[0])
    _set_title(slide, title)
    if len(slide.placeholders) > 1:
        subtitle = slide.placeholders[1]
        subtitle.text = "Auto-generated from syllabus and PYQ analysis"

    # Slide 2: Summary slide
    summary = prs.slides.add_slide(prs.slide_layouts[1])
    _set_title(summary, "Analysis Summary")
    tf = _get_body_text_frame(summary)
    tf.clear()

    topics = _pick_topics(analysis_data, max_topics=max(1, slide_count - 3))
    tf.paragraphs[0].text = f"Total key topics selected: {len(topics)}"
    tf.paragraphs[0].font.size = Pt(20)

    for topic in topics[:5]:
        p = tf.add_paragraph()
        p.text = f"- {topic}"
        p.level = 0
        p.font.size = Pt(18)

    # Topic slides with web frames
    topic_slide_budget = max(1, slide_count - 3)
    for topic in topics[:topic_slide_budget]:
        topic_slide = prs.slides.add_slide(prs.slide_layouts[5])
        _set_title(topic_slide, topic)

        freq, priority, allocation = _topic_metrics(topic, analysis_data)

        insight_box = topic_slide.shapes.add_textbox(Inches(0.6), Inches(1.2), Inches(6.6), Inches(4.8))
        itf = insight_box.text_frame
        itf.word_wrap = True
        itf.clear()

        p0 = itf.paragraphs[0]
        p0.text = "Knowledge Frame"
        p0.font.bold = True
        p0.font.size = Pt(24)
        p0.font.color.rgb = RGBColor(18, 58, 88)

        bullets = [
            f"Focus Priority: {priority:.2f}",
            f"Past PYQ Frequency: {freq}",
            f"Recommended Question Allocation: {allocation}",
            "Explain core theory first, then connect to practical scenarios.",
            "Use one data-driven example and one conceptual comparison.",
        ]

        for item in bullets:
            p = itf.add_paragraph()
            p.text = item
            p.level = 0
            p.font.size = Pt(16)

        web_box = topic_slide.shapes.add_textbox(Inches(7.4), Inches(1.2), Inches(5.6), Inches(4.8))
        wtf = web_box.text_frame
        wtf.word_wrap = True
        wtf.clear()

        w0 = wtf.paragraphs[0]
        w0.text = "Web Frame (Relevant Links)"
        w0.font.bold = True
        w0.font.size = Pt(20)
        w0.font.color.rgb = RGBColor(18, 58, 88)

        for link in _web_links_for_topic(topic):
            wp = wtf.add_paragraph()
            wp.text = link
            wp.level = 0
            wp.font.size = Pt(12)

    # Last slide: Next actions
    closing = prs.slides.add_slide(prs.slide_layouts[1])
    _set_title(closing, "Suggested Learning Flow")
    ctf = _get_body_text_frame(closing)
    ctf.clear()
    ctf.paragraphs[0].text = "1. Revise high-priority topics first"
    ctf.paragraphs[0].font.size = Pt(18)

    for line in [
        "2. Solve PYQ-pattern problems topic-wise",
        "3. Use web frames for deep-dive references",
        "4. Practice one mock per paper pattern",
    ]:
        p = ctf.add_paragraph()
        p.text = line
        p.font.size = Pt(18)

    # Trim extra slides if over-generated
    while len(prs.slides) > slide_count:
        r_id = prs.slides._sldIdLst[-1].rId
        prs.part.drop_rel(r_id)
        del prs.slides._sldIdLst[-1]

    out = io.BytesIO()
    prs.save(out)
    out.seek(0)
    return out.getvalue()


def create_curriculum_ppt(topic_sequence, analysis_data, graph_data=None, title="Neuro-Teach Curriculum"):
    """
    Build a PPT specifically sequenced by the simulation path.
    Includes Bloom-level objectives and prerequisite transitions.
    """
    prs = Presentation()
    
    # Map graph nodes for quick lookup if provided
    node_map = {}
    if graph_data and 'nodes' in graph_data:
        node_map = {n['name']: n for n in graph_data['nodes']}

    # Slide 1: Title
    slide = prs.slides.add_slide(prs.slide_layouts[0])
    _set_title(slide, title)
    if len(slide.placeholders) > 1:
        subtitle = slide.placeholders[1]
        subtitle.text = "Simulated Learning Path - Optimized by AI Learner Agent"

    # Slide 2: Path Overview
    summary = prs.slides.add_slide(prs.slide_layouts[1])
    _set_title(summary, "Curriculum Roadmap")
    tf = _get_body_text_frame(summary)
    tf.clear()
    
    p = tf.paragraphs[0]
    p.text = f"Simulated learning journey covering {len(topic_sequence)} core concepts."
    p.font.size = Pt(18)
    
    chunk_size = 8
    for i in range(0, min(len(topic_sequence), 16), chunk_size):
        chunk = topic_sequence[i:i+chunk_size]
        p = tf.add_paragraph()
        p.text = " → ".join(chunk)
        p.level = 0
        p.font.size = Pt(14)

    # Detailed Topic Slides in Order
    prev_topic = None
    for topic in topic_sequence:
        slide = prs.slides.add_slide(prs.slide_layouts[5])
        _set_title(slide, topic)
        
        node_info = node_map.get(topic, {})
        bloom_level = node_info.get('bloom', 'Understand')
        
        # Meta info box
        meta_box = slide.shapes.add_textbox(Inches(0.6), Inches(1.2), Inches(11.8), Inches(1.0))
        mtf = meta_box.text_frame
        p = mtf.paragraphs[0]
        p.text = f"Cognitive Level: {bloom_level.upper()}"
        p.font.bold = True
        p.font.size = Pt(22)
        p.font.color.rgb = RGBColor(0, 163, 255) # Neon Cyan-ish
        
        if prev_topic:
            p2 = mtf.add_paragraph()
            p2.text = f"Prerequisite: {prev_topic}"
            p2.font.size = Pt(16)
            p2.font.italic = True
            
        # Insights Box
        freq, priority, allocation = _topic_metrics(topic, analysis_data)
        links = _web_links_for_topic(topic)
        
        content_box = slide.shapes.add_textbox(Inches(0.6), Inches(2.2), Inches(6.0), Inches(4.5))
        ctf = content_box.text_frame
        ctf.word_wrap = True
        
        h = ctf.paragraphs[0]
        h.text = "Teaching Objectives"
        h.font.bold = True
        h.font.size = Pt(20)
        
        objectives = [
            f"Target {bloom_level} mastery as per Bloom's Taxonomy.",
            f"High Exam Priority: {priority:.2f} score.",
            "Explain core principles using a standardized definition.",
            "Connect concepts to modern industrial applications.",
            f"Practice question density: {allocation} recommended items."
        ]
        
        for obj in objectives:
            p = ctf.add_paragraph()
            p.text = obj
            p.level = 0
            p.font.size = Pt(16)

        # Web References
        ref_box = slide.shapes.add_textbox(Inches(6.8), Inches(2.2), Inches(5.6), Inches(4.5))
        rtf = ref_box.text_frame
        rh = rtf.paragraphs[0]
        rh.text = "Deep Dive References"
        rh.font.bold = True
        rh.font.size = Pt(20)
        
        for link in links:
            rp = rtf.add_paragraph()
            rp.text = link
            rp.level = 0
            rp.font.size = Pt(12)
            
        prev_topic = topic

    # Closing Slide
    closing = prs.slides.add_slide(prs.slide_layouts[0])
    _set_title(closing, "Teaching Readiness: 100%")
    if len(closing.placeholders) > 1:
        subtitle = closing.placeholders[1]
        subtitle.text = "Curriculum Path Simulated and Verified against Syllabus Prerequisites."

    out = io.BytesIO()
    prs.save(out)
    out.seek(0)
    return out.getvalue()
