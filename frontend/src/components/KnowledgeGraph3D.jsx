import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import ForceGraph3D from '3d-force-graph';

/**
 * KnowledgeGraph3D - A Three.js bridge for 3d-force-graph with Classroom Simulation support.
 */
const KnowledgeGraph3D = ({ 
  data, 
  simulationActive = false, 
  activeNodeIndex = -1,
  classroomSimActive = false,
  masteryData = [] // Array of { topic: string, average_mastery: float }
}) => {
  const containerRef = useRef(null);
  const graphInstance = useRef(null);

  useEffect(() => {
    if (!containerRef.current) return;

    // Initialize the graph if it doesn't exist
    if (!graphInstance.current) {
      graphInstance.current = ForceGraph3D()(containerRef.current)
        .nodeLabel('name')
        .nodeColor(node => {
          if (classroomSimActive && masteryData.length > 0) {
              const nodeMastery = masteryData.find(m => m.topic === node.name);
              if (nodeMastery) {
                  const r = Math.floor(255 * (1 - nodeMastery.average_mastery));
                  const g = Math.floor(255 * nodeMastery.average_mastery);
                  return `rgb(${r}, ${g}, 50)`;
              }
          }
          if (simulationActive && activeNodeIndex !== -1 && data.nodes[activeNodeIndex]?.id === node.id) {
            return '#00f3ff';
          }
          return node.color;
        })
        .nodeRelSize(1) // Base multiplier
        .nodeVal(node => node.val || 5)
        .nodeOpacity(0.9)
        .linkOpacity(0.2)
        .linkWidth(1)
        .linkDirectionalParticles(2)
        .linkDirectionalParticleSpeed(d => 0.005)
        .linkDirectionalArrowLength(3.5)
        .linkDirectionalArrowRelPos(1)
        .nodeThreeObject(node => {
            const isActive = activeNodeIndex !== -1 && data.nodes[activeNodeIndex]?.id === node.id;
            const size = node.val || 5;
            
            const group = new THREE.Group();
            
            // Bloom-specific geometry selection
            let geometry;
            if (node.bloom === 'Create' || node.bloom === 'Evaluate') {
                geometry = new THREE.OctahedronGeometry(size);
            } else if (node.bloom === 'Analyze' || node.bloom === 'Apply') {
                geometry = new THREE.IcosahedronGeometry(size);
            } else {
                geometry = new THREE.SphereGeometry(size);
            }

            const mesh = new THREE.Mesh(
                geometry,
                new THREE.MeshPhongMaterial({ 
                    color: node.color, 
                    transparent: true, 
                    opacity: isActive ? 1 : 0.8,
                    shininess: 100
                })
            );
            group.add(mesh);

            if (isActive) {
                // Glow effect for active focus
                const glow = new THREE.Mesh(
                    geometry,
                    new THREE.MeshBasicMaterial({ color: '#00f3ff', transparent: true, opacity: 0.3, side: THREE.BackSide })
                );
                glow.scale.set(1.4, 1.4, 1.4);
                group.add(glow);

                // Student Particles for Classroom Sim
                if (classroomSimActive) {
                    for (let i = 0; i < 15; i++) {
                        const student = new THREE.Mesh(
                            new THREE.SphereGeometry(0.8),
                            new THREE.MeshBasicMaterial({ color: '#fff', transparent: true, opacity: 0.8 })
                        );
                        const dist = size * 2 + Math.random() * 5;
                        const angle = Math.random() * Math.PI * 2;
                        student.position.set(Math.cos(angle) * dist, Math.sin(angle) * dist, (Math.random() - 0.5) * 10);
                        group.add(student);
                    }
                }
            }
            return group;
        })
        .nodeThreeObjectExtend(false)
        .onNodeClick(node => {
          const distance = 100;
          const distRatio = 1 + distance / Math.hypot(node.x, node.y, node.z);
          graphInstance.current.cameraPosition(
            { x: node.x * distRatio, y: node.y * distRatio, z: node.z * distRatio },
            node,
            2000
          );
        });

      // Spread out the graph with repulsion forces
      const linkForce = graphInstance.current.d3Force('link');
      if (linkForce) linkForce.distance(d => d.source.val === 10 ? 80 : 40);
      graphInstance.current.d3Force('charge').strength(-300);
    }

    // Update data
    if (data) {
      graphInstance.current.graphData(data);
    }

    // Handle Simulation Tracking
    if (simulationActive && activeNodeIndex !== -1 && data.nodes[activeNodeIndex]) {
      const node = data.nodes[activeNodeIndex];
      const graphNodes = graphInstance.current.graphData().nodes;
      const targetNode = graphNodes.find(n => n.id === node.id);

      if (targetNode && targetNode.x !== undefined) {
        const distance = 100;
        const distRatio = 1 + distance / Math.hypot(targetNode.x, targetNode.y, targetNode.z);
        
        graphInstance.current.cameraPosition(
          { x: targetNode.x * distRatio, y: targetNode.y * distRatio, z: targetNode.z * distRatio },
          targetNode,
          1500
        );
        
        // Force refresh to update object orientation and colors
        graphInstance.current.nodeColor(graphInstance.current.nodeColor());
        graphInstance.current.nodeThreeObject(graphInstance.current.nodeThreeObject());
      }
    }

    // Handle window resize
    const handleResize = () => {
      if (graphInstance.current) {
          graphInstance.current.width(containerRef.current.clientWidth);
          graphInstance.current.height(containerRef.current.clientHeight);
      }
    };
    window.addEventListener('resize', handleResize);

    return () => {
      window.removeEventListener('resize', handleResize);
      if (graphInstance.current) {
        graphInstance.current._destructor();
        graphInstance.current = null;
      }
    };
  }, [data, simulationActive, activeNodeIndex, classroomSimActive, masteryData]);

  return (
    <div 
      ref={containerRef} 
      style={{ width: '100%', height: '100%', background: '#000814' }} 
    />
  );
};

export default KnowledgeGraph3D;
