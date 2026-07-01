from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.units import inch, cm
from reportlab.lib.enums import TA_CENTER, TA_LEFT, TA_JUSTIFY
from reportlab.lib import colors
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle, PageBreak, KeepTogether
from reportlab.lib.colors import HexColor
from io import BytesIO
import re
import markdown
from xml.sax.saxutils import escape

def parse_markdown_table(lines):
    """Parse markdown table into data structure for ReportLab"""
    if not lines or len(lines) < 2:
        return None
    
    # Remove leading/trailing pipes and split
    rows = []
    for line in lines:
        cells = [cell.strip() for cell in line.strip('|').split('|')]
        rows.append(cells)
    
    # Skip separator line (second row with dashes)
    if len(rows) >= 2:
        return [rows[0]] + rows[2:]
    return rows

def create_pdf(text, college_name="COLLEGE OF ENGINEERING", header_image_path=None, header_text=None):
    """Create professional PDF with table support using ReportLab"""
    buffer = BytesIO()
    doc = SimpleDocTemplate(
        buffer,
        pagesize=A4,
        rightMargin=2*cm,
        leftMargin=2*cm,
        topMargin=2.5*cm,
        bottomMargin=2*cm,
        title="Question Paper"
    )
    
    # Define Styles
    styles = getSampleStyleSheet()
    
    # Custom styles for professional look
    styles.add(ParagraphStyle(
        name='InstitutionHeader',
        parent=styles['Normal'],
        fontSize=16,
        textColor=HexColor('#1a1a1a'),
        spaceAfter=6,
        alignment=TA_CENTER,
        fontName='Helvetica-Bold'
    ))
    
    styles.add(ParagraphStyle(
        name='SubHeader',
        parent=styles['Normal'],
        fontSize=13,
        textColor=HexColor('#2c2c2c'),
        spaceAfter=4,
        alignment=TA_CENTER,
        fontName='Helvetica-Bold'
    ))
    
    styles.add(ParagraphStyle(
        name='QuestionHeader',
        parent=styles['Normal'],
        fontSize=12,
        textColor=HexColor('#000000'),
        spaceAfter=10,
        spaceBefore=10,
        fontName='Helvetica-Bold',
        backColor=HexColor('#f0f0f0'),
        borderPadding=8,
        leading=16
    ))
    
    styles.add(ParagraphStyle(
        name='QuestionPart',
        parent=styles['Normal'],
        fontSize=11,
        textColor=HexColor('#000000'),
        spaceAfter=6,
        spaceBefore=6,
        fontName='Helvetica-Bold',
        leftIndent=0
    ))
    
    styles.add(ParagraphStyle(
        name='BodyText',
        parent=styles['Normal'],
        fontSize=11,
        textColor=HexColor('#1a1a1a'),
        spaceAfter=6,
        alignment=TA_JUSTIFY,
        fontName='Times-Roman',
        leading=14,
        leftIndent=20
    ))
    
    styles.add(ParagraphStyle(
        name='NumberedList',
        parent=styles['Normal'],
        fontSize=11,
        textColor=HexColor('#1a1a1a'),
        spaceAfter=4,
        fontName='Times-Roman',
        leftIndent=40,
        leading=13
    ))
    
    # Build document content
    story = []
    
    # Professional Header
    if header_text:
        header_lines = header_text.split('\n')
        for i, line in enumerate(header_lines):
            style = 'InstitutionHeader' if i == 0 else 'SubHeader'
            story.append(Paragraph(escape(line.strip()), styles[style]))
    else:
        story.append(Paragraph(escape(college_name.upper()), styles['InstitutionHeader']))
        story.append(Paragraph("EXAMINATION - 2023", styles['SubHeader']))
    
    # Horizontal line
    story.append(Spacer(1, 0.2*cm))
    
    # Parse and process markdown content
    lines = text.split('\n')
    i = 0
    
    while i < len(lines):
        line = lines[i].strip()
        
        # Skip empty lines
        if not line:
            story.append(Spacer(1, 0.15*cm))
            i += 1
            continue
        
        # Check for markdown table
        if '|' in line and i + 1 < len(lines) and '-|-' in lines[i + 1]:
            # Extract table lines
            table_lines = [line]
            j = i + 1
            while j < len(lines) and '|' in lines[j]:
                table_lines.append(lines[j])
                j += 1
            
            # Parse and create table
            table_data = parse_markdown_table(table_lines)
            if table_data:
                # Create professional table
                t = Table(table_data, hAlign='LEFT')
                t.setStyle(TableStyle([
                    ('BACKGROUND', (0, 0), (-1, 0), HexColor('#e0e0e0')),
                    ('TEXTCOLOR', (0, 0), (-1, 0), colors.black),
                    ('ALIGN', (0, 0), (-1, -1), 'CENTER'),
                    ('FONTNAME', (0, 0), (-1, 0), 'Helvetica-Bold'),
                    ('FONTSIZE', (0, 0), (-1, 0), 11),
                    ('FONTNAME', (0, 1), (-1, -1), 'Times-Roman'),
                    ('FONTSIZE', (0, 1), (-1, -1), 10),
                    ('BOTTOMPADDING', (0, 0), (-1, 0), 10),
                    ('TOPPADDING', (0, 0), (-1, 0), 10),
                    ('BOTTOMPADDING', (0, 1), (-1, -1), 8),
                    ('TOPPADDING', (0, 1), (-1, -1), 8),
                    ('GRID', (0, 0), (-1, -1), 1, colors.black),
                    ('VALIGN', (0, 0), (-1, -1), 'MIDDLE'),
                ]))
                story.append(Spacer(1, 0.2*cm))
                story.append(t)
                story.append(Spacer(1, 0.3*cm))
            
            i = j
            continue
        
        # Section Headers (## Q1, ## Q2)
        if line.startswith('##'):
            header_text = line.replace('#', '').strip()
            story.append(Spacer(1, 0.3*cm))
            story.append(Paragraph(escape(header_text), styles['QuestionHeader']))
            i += 1
            continue
        
        # Bold text (**text**)
        if line.startswith('**') and line.endswith('**'):
            text_content = line.replace('**', '').strip()
            story.append(Paragraph(f"<b>{escape(text_content)}</b>", styles['BodyText']))
            i += 1
            continue
        
        # Question parts: (a), (b), (i), (ii)
        if re.match(r'^\([a-d]\)|\([ivxlc]+\)', line, re.IGNORECASE):
            parts = line.split(' ', 1)
            label = parts[0]
            content = parts[1] if len(parts) > 1 else ""
            story.append(Paragraph(f"<b>{escape(label)}</b> {escape(content)}", styles['QuestionPart']))
            i += 1
            continue
        
        # Numbered lists
        if re.match(r'^\d+[\.\)]\s', line):
            story.append(Paragraph(escape(line), styles['NumberedList']))
            i += 1
            continue
        
        # Regular text
        story.append(Paragraph(escape(line), styles['BodyText']))
        i += 1
    
    # Build PDF
    doc.build(story)
    
    # Get PDF bytes
    pdf_bytes = buffer.getvalue()
    buffer.close()
    
    return pdf_bytes


def create_session_plan_pdf(topic_sequence, analysis_data, graph_data=None, college_name="COLLEGE OF ENGINEERING"):
    """
    Build a professional PDF Teaching Session Plan from a simulation sequence.
    Cleans data (removes nulls/zeros) and formats as a roadmap.
    """
    buffer = BytesIO()
    doc = SimpleDocTemplate(
        buffer,
        pagesize=A4,
        rightMargin=1.5*cm,
        leftMargin=1.5*cm,
        topMargin=2*cm,
        bottomMargin=2*cm,
        title="Session Plan"
    )
    
    styles = getSampleStyleSheet()
    
    # Custom styles
    styles.add(ParagraphStyle(
        name='MainHeader',
        parent=styles['Normal'],
        fontSize=18,
        textColor=HexColor('#1a1a1a'),
        alignment=TA_CENTER,
        fontName='Helvetica-Bold',
        spaceAfter=12
    ))
    
    styles.add(ParagraphStyle(
        name='SubHeader',
        parent=styles['Normal'],
        fontSize=13,
        textColor=HexColor('#2c2c2c'),
        spaceAfter=4,
        alignment=TA_CENTER,
        fontName='Helvetica-Bold'
    ))

    styles.add(ParagraphStyle(
        name='SectionHeader',
        parent=styles['Normal'],
        fontSize=14,
        textColor=HexColor('#2c3e50'), # Dark Blue
        alignment=TA_LEFT,
        fontName='Helvetica-Bold',
        spaceBefore=12,
        spaceAfter=8,
        backColor=HexColor('#f8f9fa'),
        borderPadding=5
    ))

    styles.add(ParagraphStyle(
        name='SessionLabel',
        parent=styles['Normal'],
        fontSize=11,
        textColor=HexColor('#4a90e2'),
        fontName='Helvetica-Bold',
        spaceBefore=10
    ))

    # Build Content
    story = []
    
    # Header
    story.append(Paragraph(escape(college_name.upper()), styles['MainHeader']))
    story.append(Paragraph("AI-SIMULATED TEACHING SESSION PLAN", styles['SubHeader']))
    story.append(Spacer(1, 0.5*cm))
    story.append(Paragraph(f"This curriculum roadmap includes <b>{len(topic_sequence)}</b> sessions optimized for cognitive growth.", styles['BodyText']))
    story.append(Spacer(1, 0.5*cm))

    # Roadmap Table
    roadmap_data = [['#', 'Topic', 'Cognitive Level', 'Priority']]
    node_map = {n['name']: n for n in graph_data.get('nodes', [])} if graph_data else {}
    
    for i, topic in enumerate(topic_sequence, 1):
        # Data Cleaning: No nulls/zeros
        node_info = node_map.get(topic, {})
        bloom = node_info.get('bloom', 'Understand')
        
        raw_priority = analysis_data.get("priority_scores", {}).get(topic, 0)
        priority_label = f"{raw_priority:.2f}" if raw_priority > 0 else "Standard"

        roadmap_data.append([str(i), topic, bloom, priority_label])

    # Table styling
    t = Table(roadmap_data, colWidths=[1*cm, 8*cm, 4*cm, 4*cm], hAlign='LEFT')
    t.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (-1, 0), HexColor('#2c3e50')),
        ('TEXTCOLOR', (0, 0), (-1, 0), colors.whitesmoke),
        ('ALIGN', (0, 0), (-1, -1), 'CENTER'),
        ('FONTNAME', (0, 0), (-1, 0), 'Helvetica-Bold'),
        ('FONTSIZE', (0, 0), (-1, 0), 12),
        ('GRID', (0, 0), (-1, -1), 0.5, colors.grey),
        ('VALIGN', (0, 0), (-1, -1), 'MIDDLE'),
        ('BOTTOMPADDING', (0, 0), (-1, -1), 6),
        ('TOPPADDING', (0, 0), (-1, -1), 6),
    ]))
    story.append(t)
    story.append(PageBreak())

    # Detailed Sessions (Sanitized)
    for i, topic in enumerate(topic_sequence, 1):
        node_info = node_map.get(topic, {})
        bloom = node_info.get('bloom', 'Understand')
        
        story.append(Paragraph(f"Session {i}: {topic}", styles['SectionHeader']))
        
        # Meta info in two columns
        freq = analysis_data.get("frequency", {}).get(topic, 0)
        allocation = analysis_data.get("default_allocation", {}).get(topic, 0)
        
        # Sanitize Nulls
        freq_text = f"Analyzed in {freq} Previous Papers" if freq > 0 else "Theoretical Foundation"
        allocation_text = f"Suggested Practice Depth: {allocation} Qs" if allocation > 0 else "Topic Coverage: Comprehensive Study"

        meta_table = Table([
            [Paragraph(f"<b>Bloom Level:</b> {bloom}", styles['BodyText']), 
             Paragraph(f"<b>Sequence Position:</b> {i}", styles['BodyText'])],
            [Paragraph(f"<b>Frequency:</b> {freq_text}", styles['BodyText']), 
             Paragraph(f"<b>Focus:</b> {allocation_text}", styles['BodyText'])]
        ], colWidths=[9*cm, 9*cm], hAlign='LEFT')
        
        story.append(meta_table)
        story.append(Spacer(1, 0.3*cm))
        
        # Strategy
        story.append(Paragraph("Teaching Strategy:", styles['SessionLabel']))
        strategy_bullets = [
            f"Deliver content specifically targeting the {bloom.upper()} phase.",
            "Use comparative analysis with previous session concepts.",
            f"Reference: [https://www.google.com/search?q={escape(topic.replace(' ', '+'))}+lecture]"
        ]
        for bullet in strategy_bullets:
            story.append(Paragraph(f"• {bullet}", styles['NumberedList']))
            
        story.append(Spacer(1, 0.5*cm))
        
        # Keep together or break page every few items
        if i % 4 == 0:
            story.append(PageBreak())

    # Build PDF
    doc.build(story)
    pdf_bytes = buffer.getvalue()
    buffer.close()
    return pdf_bytes
