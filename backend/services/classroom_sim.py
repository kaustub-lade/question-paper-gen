import random

STUDENT_PERSONAS = {
    'FastTracker': {'gain': 1.4, 'retention': 0.95, 'difficulty_penalty': 0.5, 'color': '#00f3ff'},
    'DeepDiver': {'gain': 0.8, 'retention': 0.99, 'difficulty_penalty': 0.3, 'color': '#756bb1'},
    'TheSprinter': {'gain': 1.6, 'retention': 0.70, 'difficulty_penalty': 1.2, 'color': '#de2d26'},
    'TheKinetic': {'gain': 1.1, 'retention': 0.90, 'difficulty_penalty': 0.8, 'color': '#31a354'},
    'VisualLearner': {'gain': 1.2, 'retention': 0.85, 'difficulty_penalty': 0.7, 'color': '#fdd0a2'},
    'LoneWolf': {'gain': 1.0, 'retention': 0.92, 'difficulty_penalty': 0.9, 'color': '#3182bd'},
    'TheProcrastinator': {'gain': 0.7, 'retention': 0.96, 'difficulty_penalty': 0.4, 'color': '#fb6a4a'},
    'TheHobbyist': {'gain': 0.9, 'retention': 0.80, 'difficulty_penalty': 1.5, 'color': '#ff9900'},
    'TheScholar': {'gain': 1.3, 'retention': 0.98, 'difficulty_penalty': 0.2, 'color': '#e1e1e1'},
    'ThePractical': {'gain': 1.1, 'retention': 0.88, 'difficulty_penalty': 1.1, 'color': '#9b59b6'}
}

class StudentAgent:
    def __init__(self, student_id, persona_name=None):
        self.id = student_id
        if not persona_name or persona_name not in STUDENT_PERSONAS:
            persona_name = random.choice(list(STUDENT_PERSONAS.keys()))
        
        self.persona_name = persona_name
        p = STUDENT_PERSONAS[persona_name]
        self.adaptive_power = p['gain']
        self.retention = p['retention']
        self.difficulty_penalty = p['difficulty_penalty']
        self.color = p['color']
        
        self.mastery = {} # topic_name: float (0.0 to 1.0)
        self.frustration = 0.0

    def learn(self, topic_name, bloom_level, cycles=1):
        """Simulate a learning session for a specific topic."""
        bloom_weights = {
            'Remember': 0.35,
            'Understand': 0.30,
            'Apply': 0.25,
            'Analyze': 0.20,
            'Evaluate': 0.15,
            'Create': 0.10
        }
        
        base_gain = bloom_weights.get(bloom_level, 0.15)
        # Learning gain is scaled by persona attributes
        gain = (base_gain * self.adaptive_power * cycles)
        
        current = self.mastery.get(topic_name, 0.0)
        new_mastery = min(1.0, current + gain)
        self.mastery[topic_name] = new_mastery
        
        return new_mastery

class ClassroomSimulation:
    def __init__(self, use_personas=False):
        if use_personas:
            self.students = [StudentAgent(i, persona) for i, persona in enumerate(STUDENT_PERSONAS.keys())]
        else:
            self.students = [StudentAgent(i) for i in range(20)]
        self.history = []

    def run_simulation(self, topic_sequence, graph_data, adaptive_remedial=False):
        """Run the teaching agent through a specific sequence."""
        node_map = {n['name']: n for n in graph_data.get('nodes', [])}
        mastery_timeline = []
        
        for topic_name in topic_sequence:
            node = node_map.get(topic_name, {})
            bloom = node.get('bloom', 'Understand')
            
            # Base simulation: 3 Cycles of teaching per topic
            cycles_to_run = 3
            class_mastery = []
            
            for cycle in range(cycles_to_run):
                class_mastery = []
                for student in self.students:
                    m = student.learn(topic_name, bloom)
                    class_mastery.append(m)
                
                # Adaptive Strategy: If class is struggling, add 2 more cycles
                avg_m = sum(class_mastery) / len(class_mastery)
                if adaptive_remedial and cycle == cycles_to_run - 1 and avg_m < 0.6 and cycles_to_run < 5:
                    cycles_to_run += 2 # Remediation boost

            # Record final class mastery for this topic
            avg_mastery = sum(class_mastery) / len(class_mastery)
            mastery_timeline.append({
                "topic": topic_name,
                "average_mastery": avg_mastery,
                "struggling_students": len([m for m in class_mastery if m < 0.6]),
                "cycles_used": cycles_to_run
            })
            
        return mastery_timeline

def optimize_teaching_pattern(graph_data, analysis_data):
    """
    Compares different teaching paths and returns the one with
    the highest final aggregate class mastery.
    """
    nodes = graph_data.get('nodes', [])
    if not nodes:
        return [], []

    # Path 1: Default Bloom (Remember -> Create)
    BLOOM_ORDER = ['Remember', 'Understand', 'Apply', 'Analyze', 'Evaluate', 'Create']
    bloom_path = sorted(nodes, key=lambda x: BLOOM_ORDER.index(x['bloom']) if x['bloom'] in BLOOM_ORDER else 1)
    bloom_seq = [n['name'] for n in bloom_path]
    
    # Path 2: Priority First (High scores first)
    priority_scores = analysis_data.get('priority_scores', {})
    priority_path = sorted(nodes, key=lambda x: priority_scores.get(x['name'], 0), reverse=True)
    priority_seq = [n['name'] for n in priority_path]

    # Simulate and Compare
    sim_bloom = ClassroomSimulation(use_personas=True)
    timeline_bloom = sim_bloom.run_simulation(bloom_seq, graph_data)
    score_bloom = sum([t['average_mastery'] for t in timeline_bloom])

    sim_priority = ClassroomSimulation(use_personas=True)
    timeline_priority = sim_priority.run_simulation(priority_seq, graph_data)
    score_priority = sum([t['average_mastery'] for t in timeline_priority])
    
    sim_adaptive = ClassroomSimulation(use_personas=True)
    timeline_adaptive = sim_adaptive.run_simulation(bloom_seq, graph_data, adaptive_remedial=True)
    score_adaptive = sum([t['average_mastery'] for t in timeline_adaptive])

    # Return the winner
    if score_adaptive >= score_bloom and score_adaptive >= score_priority:
        return bloom_seq, timeline_adaptive, "Adaptive Remediation Strategy"
    elif score_bloom >= score_priority:
        return bloom_seq, timeline_bloom, "Bloom-Optimized Pattern"
    else:
        return priority_seq, timeline_priority, "Priority-Optimized Pattern"
