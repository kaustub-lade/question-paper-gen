import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls';
import { useNavigate } from 'react-router-dom';

const API_BASE = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5001/api';

const ClassroomPage = ({ analysisData, notebookId, showLoader, hideLoader }) => {
  const containerRef = useRef(null);
  const rendererRef = useRef(null);
  const sceneRef = useRef(null);
  const cameraRef = useRef(null);
  const controlsRef = useRef(null);
  const particlesRef = useRef([]);
  const boardRef = useRef({ ctx: null, tex: null });
  const teacherRef = useRef(null);
  const navigate = useNavigate();

  const [simActive, setSimActive] = useState(false);
  const [turbo, setTurbo] = useState(1); // 1 to 10
  const [currentTopic, setCurrentTopic] = useState('Initializing...');
  const [classMastery, setClassMastery] = useState(0);
  const [students, setStudents] = useState([]);

  const STUDENT_PERSONAS = [
    { name: 'FastTracker', color: '#00f3ff', pos: [-15, 0, -10] },
    { name: 'DeepDiver', color: '#756bb1', pos: [-5, 0, -10] },
    { name: 'TheSprinter', color: '#de2d26', pos: [5, 0, -10] },
    { name: 'TheKinetic', color: '#31a354', pos: [15, 0, -10] },
    { name: 'VisualLearner', color: '#fdd0a2', pos: [-15, 0, 0] },
    { name: 'LoneWolf', color: '#3182bd', pos: [-5, 0, 0] },
    { name: 'TheProcrastinator', color: '#fb6a4a', pos: [5, 0, 0] },
    { name: 'TheHobbyist', color: '#ff9900', pos: [15, 0, 0] },
    { name: 'TheScholar', color: '#e1e1e1', pos: [-5, 0, 10] },
    { name: 'ThePractical', color: '#9b59b6', pos: [5, 0, 10] },
  ];

  // Update Blackboard Text
  useEffect(() => {
    if (boardRef.current.ctx) {
        const ctx = boardRef.current.ctx;
        ctx.fillStyle = '#1e1e1e';
        ctx.fillRect(0, 0, 1024, 512);

        ctx.font = 'bold 30px "Comic Sans MS", cursive, sans-serif';
        ctx.fillStyle = 'rgba(255,255,255,0.4)';
        ctx.textAlign = 'left';
        ctx.fillText('Neuro-Sync Class v2.5', 40, 50);

        ctx.font = 'bold 55px "Comic Sans MS", cursive, sans-serif';
        ctx.fillStyle = '#00f3ff';
        ctx.textAlign = 'center';
        ctx.fillText('NOW TEACHING:', 512, 180);
        
        ctx.font = 'bold 70px "Comic Sans MS", cursive, sans-serif';
        ctx.fillStyle = 'white';
        const wrappedTopic = currentTopic.length > 30 ? currentTopic.substring(0, 27) + "..." : currentTopic;
        ctx.fillText(wrappedTopic.toUpperCase(), 512, 280);

        ctx.font = '30px "Comic Sans MS", cursive, sans-serif';
        ctx.fillStyle = 'rgba(255,255,255,0.7)';
        ctx.fillText(`Strategy: ${simActive ? 'Adaptive Remediation Enabled' : 'Waiting...'}`, 512, 450);

        boardRef.current.tex.needsUpdate = true;
    }
  }, [currentTopic, simActive]);

  useEffect(() => {
    if (!analysisData) {
        navigate('/studio');
        return;
    }

    // Initialize Scene
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#000814');
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(65, window.innerWidth / window.innerHeight, 0.1, 1000);
    camera.position.set(0, 35, 60);
    camera.lookAt(0, 5, -20);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    containerRef.current.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.05;
    controls.maxPolarAngle = Math.PI / 2.1; // Limit tilt to avoid looking under floor
    controlsRef.current = controls;

    // Environment
    const floor = new THREE.Mesh(
        new THREE.PlaneGeometry(120, 120),
        new THREE.MeshPhongMaterial({ color: '#0d1117', side: THREE.DoubleSide })
    );
    floor.rotation.x = Math.PI / 2;
    floor.position.y = -2;
    scene.add(floor);

    const floorGrid = new THREE.GridHelper(120, 20, '#00f3ff', '#1a202c');
    floorGrid.position.y = -1.95;
    floorGrid.material.opacity = 0.15;
    floorGrid.material.transparent = true;
    scene.add(floorGrid);

    const ceilGeo = new THREE.PlaneGeometry(120, 120);
    const ceilMat = new THREE.MeshPhongMaterial({ color: '#1a202c', side: THREE.DoubleSide });
    const ceiling = new THREE.Mesh(ceilGeo, ceilMat);
    ceiling.rotation.x = -Math.PI / 2;
    ceiling.position.y = 58;
    scene.add(ceiling);

    const wallMat = new THREE.MeshPhongMaterial({ color: '#1a5fb4' });
    const wallGeo = new THREE.PlaneGeometry(120, 60);

    const backWall = new THREE.Mesh(wallGeo, wallMat);
    backWall.position.set(0, 28, -60);
    scene.add(backWall);

    const leftWall = new THREE.Mesh(wallGeo, wallMat);
    leftWall.rotation.y = Math.PI / 2;
    leftWall.position.set(-60, 28, 0);
    scene.add(leftWall);

    const rightWall = new THREE.Mesh(wallGeo, wallMat);
    rightWall.rotation.y = -Math.PI / 2;
    rightWall.position.set(60, 28, 0);
    scene.add(rightWall);

    // Blackboard
    const boardGroup = new THREE.Group();
    const boardFrame = new THREE.Mesh(
        new THREE.BoxGeometry(50, 25, 1.5),
        new THREE.MeshPhongMaterial({ color: '#3e2723' })
    );
    boardGroup.add(boardFrame);

    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 512;
    const ctx = canvas.getContext('2d');
    const tex = new THREE.CanvasTexture(canvas);
    boardRef.current = { ctx, tex };

    const boardSurface = new THREE.Mesh(
        new THREE.PlaneGeometry(48, 23),
        new THREE.MeshBasicMaterial({ map: tex })
    );
    boardSurface.position.z = 0.8;
    boardGroup.add(boardSurface);
    boardGroup.position.set(0, 20, -59);
    scene.add(boardGroup);

    // Clock
    const clock = new THREE.Group();
    const face = new THREE.Mesh(new THREE.CircleGeometry(4, 32), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    const rim = new THREE.Mesh(new THREE.TorusGeometry(4, 0.4, 16, 100), new THREE.MeshBasicMaterial({ color: 0xde2d26 }));
    clock.add(face, rim);
    clock.position.set(25, 40, -59.5);
    scene.add(clock);

    // Lights
    scene.add(new THREE.AmbientLight(0xffffff, 0.4));
    const spot = new THREE.PointLight(0xffffff, 1.5);
    spot.position.set(0, 50, 20);
    scene.add(spot);

    // Staff
    const teacher = new THREE.Mesh(
        new THREE.CapsuleGeometry(2.5, 5, 4, 8),
        new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x00f3ff, emissiveIntensity: 0.6 })
    );
    teacher.position.set(0, 3, -40);
    scene.add(teacher);
    teacherRef.current = teacher;

    // Students
    const studentRefs = [];
    STUDENT_PERSONAS.forEach((p) => {
        const group = new THREE.Group();
        group.position.set(...p.pos);
        
        const head = new THREE.Mesh(new THREE.SphereGeometry(1.8), new THREE.MeshPhongMaterial({ color: p.color }));
        head.position.y = 2.5;
        group.add(head);

        const body = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.7, 4), new THREE.MeshPhongMaterial({ color: 0x222222 }));
        group.add(body);

        const desk = new THREE.Mesh(new THREE.BoxGeometry(7, 0.4, 4.5), new THREE.MeshPhongMaterial({ color: 0xffcc00 }));
        desk.position.set(0, 1.5, 4);
        group.add(desk);

        const legGeo = new THREE.CylinderGeometry(0.15, 0.15, 3.5);
        const legMat = new THREE.MeshBasicMaterial({ color: 0x111111 });
        [[-3, 0, 2.5], [3, 0, 2.5], [-3, 0, 5.5], [3, 0, 5.5]].forEach(lp => {
            const leg = new THREE.Mesh(legGeo, legMat);
            leg.position.set(...lp);
            group.add(leg);
        });

        scene.add(group);
        studentRefs.push({ mesh: head, persona: p.name });
    });
    setStudents(studentRefs);

    const animate = () => {
        requestAnimationFrame(animate);
        
        if (controlsRef.current) {
            controlsRef.current.update();
        }

        if (teacherRef.current) {
            teacherRef.current.position.y = 5 + Math.sin(Date.now() * 0.002) * 0.8;
        }

        particlesRef.current.forEach((p, idx) => {
            p.mesh.position.lerp(p.target, 0.1);
            if (p.mesh.position.distanceTo(p.target) < 1) {
                if (sceneRef.current) sceneRef.current.remove(p.mesh);
                particlesRef.current.splice(idx, 1);
            }
        });

        renderer.render(scene, camera);
    };
    animate();

    const handleResize = () => {
        camera.aspect = window.innerWidth / window.innerHeight;
        camera.updateProjectionMatrix();
        renderer.setSize(window.innerWidth, window.innerHeight);
    };
    window.addEventListener('resize', handleResize);

    return () => {
        window.removeEventListener('resize', handleResize);
        if (controlsRef.current) controlsRef.current.dispose();
        if (rendererRef.current) rendererRef.current.dispose();
    };
  }, [analysisData]);

  const spawnParticles = (targetPos) => {
    if (!sceneRef.current) return;
    const pMesh = new THREE.Mesh(new THREE.SphereGeometry(0.35), new THREE.MeshBasicMaterial({ color: 0x00f3ff }));
    pMesh.position.set(0, 6, -40);
    sceneRef.current.add(pMesh);
    particlesRef.current.push({ mesh: pMesh, target: new THREE.Vector3(...targetPos).add(new THREE.Vector3(0, 2, 0)) });
  };

  const startSession = async () => {
    if (simActive) return;
    setSimActive(true);
    showLoader("Engaging Neural Classroom Strategy...");
    
    try {
        const response = await fetch(`${API_BASE}/simulate-classroom`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ notebook_id: notebookId }),
        });
        const res = await response.json();
        if (res.error) throw new Error(res.error);

        for (const step of res.mastery_timeline) {
            setCurrentTopic(step.topic);
            setClassMastery(step.average_mastery);
            
            // Visual Update
            students.forEach(s => {
                const noise = (Math.random() - 0.5) * 0.25;
                const m = Math.min(1, step.average_mastery + noise);
                const r = Math.floor(255 * (1 - m));
                const g = Math.floor(255 * m);
                s.mesh.material.color.set(`rgb(${r}, ${g}, 50)`);
                if (Math.random() < 0.4) spawnParticles(STUDENT_PERSONAS.find(p => p.name === s.persona).pos);
            });

            await new Promise(r => setTimeout(r, 1200 / turbo));
        }
        setCurrentTopic("Course Objectives Met.");
    } catch (err) {
        alert(err.message);
    } finally {
        setSimActive(false);
        hideLoader();
    }
  };

  return (
    <div className="classroom-page">
      <div ref={containerRef} className="classroom-canvas" />
      <div className="classroom-ui">
        <div className="classroom-header">
            <button onClick={() => navigate('/graph')} className="neon-btn compact">Back to Graph</button>
            <h2 className="neon-text">Neural Classroom Hub</h2>
        </div>
        <div className="sim-panel glass">
            <div className="sim-stats">
                <div className="stat-item"><label>Current Concept</label><div className="stat-val">{currentTopic}</div></div>
                <div className="stat-item"><label>Class Mastery</label><div className="stat-val">{(classMastery * 100).toFixed(0)}%</div></div>
            </div>
            <div className="sim-controls">
                <div className="speed-control">
                    <label>Turbo Speed: {turbo}x</label>
                    <input type="range" min="1" max="10" step="1" value={turbo} onChange={(e) => setTurbo(parseInt(e.target.value))} />
                </div>
                <button onClick={startSession} disabled={simActive} className={`neon-btn full-width ${simActive ? 'disabled' : ''}`}>
                    {simActive ? 'Remedial Simulation Running...' : 'Engage Adaptive Session'}
                </button>
            </div>
        </div>
        <div className="persona-legend glass">
            <h4>Seating Chart (Personas)</h4>
            <div className="persona-grid">
                {STUDENT_PERSONAS.map(p => (
                    <div key={p.name} className="persona-item"><span className="dot" style={{ background: p.color }}></span>{p.name.replace(/([A-Z])/g, ' $1')}</div>
                ))}
            </div>
        </div>
      </div>
      <style>{`
        .classroom-page { width: 100vw; height: 100vh; overflow: hidden; position: relative; background: #000; }
        .classroom-canvas { width: 100%; height: 100%; }
        .classroom-ui { position: absolute; inset: 0; pointer-events: none; padding: 2rem; display: flex; flex-direction: column; justify-content: space-between; color: white; }
        .classroom-ui > * { pointer-events: auto; }
        .classroom-header { display: flex; align-items: center; gap: 2rem; }
        .glass { background: rgba(0, 15, 30, 0.85); backdrop-filter: blur(12px); border: 1px solid rgba(0, 243, 255, 0.25); padding: 1.5rem; border-radius: 12px; box-shadow: 0 8px 32px rgba(0,0,0,0.5); }
        .sim-panel { width: 420px; align-self: flex-end; }
        .sim-stats { display: flex; gap: 1rem; margin-bottom: 1.5rem; }
        .stat-item { flex: 1; }
        .stat-item label { font-size: 0.75rem; text-transform: uppercase; color: #00f3ff; font-weight: bold; display: block; margin-bottom: 6px; }
        .stat-val { font-size: 1.15rem; color: #fff; font-weight: 500; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; text-shadow: 0 0 10px rgba(0,243,255,0.3); }
        .speed-control { margin-bottom: 1.5rem; }
        .speed-control label { font-size: 0.85rem; color: #fff; display: block; margin-bottom: 12px; }
        .speed-control input { width: 100%; cursor: pointer; accent-color: #00f3ff; }
        .persona-legend { width: 320px; }
        .persona-legend h4 { margin-bottom: 1.2rem; color: #00f3ff; font-size: 0.95rem; border-bottom: 2px solid rgba(0, 243, 255, 0.2); padding-bottom: 8px; text-transform: uppercase; }
        .persona-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
        .persona-item { font-size: 0.75rem; color: #e0e0e0; display: flex; align-items: center; gap: 8px; }
        .dot { width: 10px; height: 10px; border-radius: 2px; }
        .disabled { opacity: 0.4; pointer-events: none; }
      `}</style>
    </div>
  );
};

export default ClassroomPage;
