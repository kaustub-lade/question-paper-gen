import re
import numpy as np
import random
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity

# --- BLOOM TAXONOMY TEMPLATES ---
BLOOM_TEMPLATES = {
    "Remember": [
        "Define {topic} and its basic principles.",
        "List the primary components and characteristics of {topic}.",
        "State the fundamental laws or rules governing {topic}.",
        "Identify the key features that distinguish {topic} from its surroundings.",
        "Recall and describe the origin and basic evolution of {topic}.",
        "What are the standard configurations commonly used in {topic}?"
    ],
    "Understand": [
        "Explain the internal working mechanism of {topic} in technical detail.",
        "Discuss the overarching significance of {topic} in the current academic domain.",
        "Describe the multifaceted relationship between {topic} and its related concepts.",
        "Interpret the core meaning of {topic} using a suitable real-world example.",
        "Summarize the main theoretical frameworks that support the study of {topic}.",
        "Illustrate the conceptual flow of {topic} and how it processes information."
    ],
    "Apply": [
        "Illustrate a specific application of {topic} in a standard practical scenario.",
        "Demonstrate how the properties of {topic} can be used to solve specific organizational problems.",
        "Apply the foundational concepts of {topic} to a hypothetical case study involving technical constraints.",
        "Determine the vital parameters related to {topic} given a set of known operational variables.",
        "How would you implement the concept of {topic} to improve existing workflows?",
        "Use your knowledge of {topic} to predict the outcome of the following scenario: [Explain Scenario]"
    ],
    "Analyze": [
        "Compare and contrast the operational efficiency of {topic} with its counterpart {related}.",
        "Analyze the long-term impact of {topic} on the overall system performance and stability.",
        "Break down the complex hierarchical structure of {topic} into its basic functional units.",
        "Detail the subtle architectural differences between {topic} and the concept of {related}.",
        "Investigate the causal relationships that lead to the failure of {topic} in modern environments.",
        "Deconstruct the evidence supporting the use of {topic} versus the alternative: {related}."
    ],
    "Evaluate": [
        "Justify the selection of {topic} over other competing methods for high-performance requirements.",
        "Evaluate the ecological and economic efficiency of {topic} compared to traditional industrial standards.",
        "Critique the fundamental limitations, potential drawbacks, and modern challenges of {topic}.",
        "Assess the feasibility and scalability of implementing {topic} in global large-scale environments.",
        "Argue for or against the integration of {topic} in mission-critical infrastructure based on security.",
        "Prioritize the factors that make {topic} the most suitable solution for contemporary research."
    ],
    "Create": [
        "Design a comprehensive integrated model that utilizes the core principles of {topic}.",
        "Propose an innovative and sustainable approach to improve the efficiency of {topic}.",
        "Formulate a new theoretical framework or paradigm based on the evolving concept of {topic}.",
        "Construct a detailed, multi-phase plan for deploying {topic} in a diverse production setting.",
        "Synthesize a unique solution that bridges the gap between {topic} and {related}.",
        "Develop an original set of guidelines for the ethical and technical advancement of {topic}."
    ]
}

# --- QUANTITATIVE / SOLVING TEMPLATES (V2 Upgrade) ---
NUMERICAL_TEMPLATES = {
    "Calculate": [
        "Calculate the value of {topic} for the given data sample: [Provide Data].",
        "Solve the following numerical problem involving {topic}: [Problem Statement].",
        "Compute the coefficients of {topic} using the method of [Method Name].",
        "Determine the numerical probability of the following {topic} event: [Scenario].",
        "Find the intercept and slope for the following {topic} dataset: [Data Table].",
        "Perform a hypothesis test for {topic} at a 5% level of significance."
    ],
    "Problem": [
        "A researcher conducts an experiment on {topic} for n=50. The score obtained is 65. Calculate the standard error.",
        "Using the concept of {topic}, find the predicted value of Y when X = [Value].",
        "Identify the type of error in the following {topic} study and suggest a correction.",
        "Formulate the null and alternative hypotheses for the given {topic} problem statement."
    ]
}

NUMERICAL_KEYWORDS = [
    "regression", "statist", "calcul", "mean", "median", "mode", "deviation",
    "probability", "inference", "intercept", "slope", "coefficient", "hypothesis",
    "math", "numerical", "error", "sampling", "test", "equation"
]

class NLPGenerator:
    def __init__(self, pyq_text_list=None):
        self.question_bank = self._extract_questions(pyq_text_list) if pyq_text_list else []
        self.vectorizer = TfidfVectorizer(stop_words='english')
        if self.question_bank:
            self.q_vectors = self.vectorizer.fit_transform(self.question_bank)

    def _extract_questions(self, texts):
        all_qs = []
        pattern = r'(?:\n|^)(?:Q\d+|[A-Z]\d+|[0-9]+\.)\s+|(?:(?<=\?)\s+)'
        for text in texts:
            parts = re.split(pattern, text)
            for p in parts:
                p = p.strip()
                if len(p) > 20:
                    all_qs.append(p)
        return list(set(all_qs))

    def is_numerical_topic(self, topic_name):
        lowered = topic_name.lower()
        return any(kw in lowered for kw in NUMERICAL_KEYWORDS)

    def find_best_match(self, topic_name):
        if not self.question_bank:
            return None
        topic_vec = self.vectorizer.transform([topic_name])
        similarities = cosine_similarity(topic_vec, self.q_vectors).flatten()
        best_idx = np.argmax(similarities)
        if similarities[best_idx] > 0.35:
            match = self.question_bank[best_idx]
            if not match.endswith('?'): match += '?'
            return match
        return None

    def generate_from_template(self, topic_name, bloom_level, related_topic=None):
        related = related_topic if related_topic else "related core concepts"
        
        # Priority for Numerical Templates if keywords found
        if self.is_numerical_topic(topic_name) and bloom_level in ["Apply", "Analyze", "Understand"]:
            if random.random() > 0.4: # 60% chance for numerical version
                templates = NUMERICAL_TEMPLATES["Calculate"] + NUMERICAL_TEMPLATES["Problem"]
                return random.choice(templates).format(topic=topic_name, related=related)

        templates = BLOOM_TEMPLATES.get(bloom_level, BLOOM_TEMPLATES["Understand"])
        return random.choice(templates).format(topic=topic_name, related=related)

def generate_nlp_paper(graph_data, pyq_texts, pattern):
    generator = NLPGenerator(pyq_texts)
    nodes = {n['id']: n for n in graph_data.get('nodes', [])}
    links = graph_data.get('links', [])
    
    relationships = {}
    for link in links:
        s, t = link['source'], link['target']
        relationships[s] = t
        relationships[t] = s

    # Sort topics by importance
    all_nodes = list(nodes.values())
    all_nodes.sort(key=lambda x: str(x.get('name', '')), reverse=True) # Secondary sort
    
    paper_sections = {}
    used_topics = set()
    
    for section_name, section_info in pattern.items():
        if isinstance(section_info, list):
            section_info = section_info[0] if len(section_info) > 0 else {}
        if not isinstance(section_info, dict):
            section_info = {}

        # V2 Multi-part Logic
        main_count = section_info.get('total_questions', 1)
        sub_count = section_info.get('subquestions_per_item', 1)
        
        # Heuristic for subquestions if not explicitly in metadata
        desc = str(section_info.get('description', '')).lower()
        if sub_count == 1:
            if " a " in desc and " b " in desc: sub_count = 2
            if " a, b, c " in desc or (" a " in desc and " b " in desc and " c " in desc): sub_count = 3
            if "short notes" in desc: sub_count = 3

        section_main_items = []
        
        for m_idx in range(main_count):
            item_subparts = []
            
            # Select unique topics for this main question
            potential_ids = [nid for nid in nodes.keys() if nid not in used_topics]
            if not potential_ids: potential_ids = list(nodes.keys()) # Cycle back if exhausted
            
            # Pick a subset of topics for sub-parts
            actual_subcount = sub_count
            m_selected_ids = random.sample(potential_ids, min(actual_subcount, len(potential_ids)))
            for nid in m_selected_ids:
                used_topics.add(nid)
            
            for s_idx, nid in enumerate(m_selected_ids):
                node = nodes[nid]
                match = generator.find_best_match(node['name'])
                
                if match:
                    # Optional: Rephrase slightly to avoid exact PYQ match if many used
                    item_subparts.append(match)
                else:
                    q = generator.generate_from_template(
                        node['name'], 
                        node['bloom'],
                        related_topic=relationships.get(nid)
                    )
                    item_subparts.append(q)
            
            section_main_items.append(item_subparts)
        
        paper_sections[section_name] = section_main_items

    # Format into High-Fidelity Markdown
    output = "## 🧩 LOCAL NLP GENERATED PAPER (HIGH-FIDELITY V2)\n\n"
    for section, main_items in paper_sections.items():
        output += f"### {section}\n"
        for i, subparts in enumerate(main_items, 1):
            if len(main_items) > 1:
                output += f"**Q{i}.**\n"
            else:
                # For sections with only 1 main question, use the section name as the Q label if it starts with Q
                label = section if str(section).startswith('Q') else f"Q{i}"
                output += f"**{label}.**\n"
                
            if len(subparts) == 1:
                output += f"{subparts[0]}\n\n"
            else:
                labels = ['(a)', '(b)', '(c)', '(d)', '(e)']
                for s_idx, q_text in enumerate(subparts):
                    lbl = labels[s_idx] if s_idx < len(labels) else f"({s_idx+1})"
                    output += f"{lbl} {q_text}\n"
                output += "\n"
        output += "\n---\n\n"
        
    return output
