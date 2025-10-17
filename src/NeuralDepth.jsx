import { useState, useRef, useEffect } from 'react';
import { Canvas, useFrame, useLoader } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import { pipeline, env } from '@xenova/transformers';
import { Upload, Loader2, Maximize } from 'lucide-react';

env.allowLocalModels = false;
env.useBrowserCache = true;

function DepthPlane({ imageMap, depthMap }) {
  const mesh = useRef();
  
  const colorTexture = useLoader(THREE.TextureLoader, imageMap);
  const displacementTexture = useLoader(THREE.TextureLoader, depthMap);

  return (
    <mesh ref={mesh} rotation={[-Math.PI / 2, 0, 0]}>
      <planeGeometry args={[10, 10, 256, 256]} />
      <meshStandardMaterial 
        map={colorTexture}
        displacementMap={displacementTexture}
        displacementScale={3}
        side={THREE.DoubleSide}
      />
    </mesh>
  );
}

export default function NeuralDepth() {
  const [image, setImage] = useState(null);
  const [depthMap, setDepthMap] = useState(null);
  const [status, setStatus] = useState("ready");
  const [progress, setProgress] = useState(0);

  const processImage = async (imageUrl) => {
    try {
      setStatus("loading");
      setProgress(10);

      const depthEstimator = await pipeline('depth-estimation', 'Xenova/depth-anything-small-hf', {
        progress_callback: (x) => {
           if(x.status === 'progress') setProgress(Math.round(x.progress));
        }
      });
      
      setStatus("processing");
      
      const result = await depthEstimator(imageUrl);
      
      console.log("Debug Result:", result); 

      const rawImage = result.depth;
      const canvas = rawImage.toCanvas();
      
      let depthUrl;

      if (typeof canvas.toDataURL === 'function') {
          depthUrl = canvas.toDataURL();
      } 
      else if (canvas.convertToBlob) {
          const blob = await canvas.convertToBlob();
          depthUrl = URL.createObjectURL(blob);
      } 
      else {
          throw new Error("Format de canvas non supporté par ce navigateur.");
      }
      
      setDepthMap(depthUrl);
      setStatus("done");

    } catch (error) {
      console.error("Erreur IA Complète:", error);
      alert("Erreur: " + error.message);
      setStatus("ready");
    }
  };

  const handleUpload = (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const url = event.target.result;
      setImage(url);
      setDepthMap(null);
      processImage(url);
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="w-full h-full bg-neutral-950 text-white font-sans relative flex flex-col">
      
      <div className="absolute top-6 left-6 z-20">
        <h1 className="text-3xl font-black italic tracking-tighter">NEURAL<span className="text-blue-500">_DEPTH</span></h1>
        <p className="text-xs text-gray-400">Powered by Transformers.js (In-Browser AI)</p>
      </div>

      <div className="flex-1 w-full h-full relative">
        
        {(!image || status !== "done") && (
            <div className="absolute inset-0 flex flex-col items-center justify-center z-10 bg-neutral-950/80 backdrop-blur-sm">
                
                {status === "ready" && (
                    <div className="text-center p-10 border-2 border-dashed border-white/20 rounded-2xl hover:border-blue-500 transition cursor-pointer relative group">
                        <input type="file" accept="image/*" onChange={handleUpload} className="absolute inset-0 opacity-0 cursor-pointer" />
                        <Upload size={48} className="mx-auto mb-4 text-gray-400 group-hover:text-blue-400 transition" />
                        <p className="font-bold text-xl">Drag & Drop une image</p>
                        <p className="text-sm text-gray-500 mt-2">JPG, PNG - L'IA va la transformer en 3D</p>
                    </div>
                )}

                {(status === "loading" || status === "processing") && (
                    <div className="text-center">
                        <Loader2 size={48} className="mx-auto mb-4 text-blue-500 animate-spin" />
                        <h2 className="text-2xl font-bold">
                            {status === "loading" ? "Chargement du modèle..." : "Analyse de la profondeur..."}
                        </h2>
                        {status === "loading" && <p className="text-blue-400 mt-2">{progress}%</p>}
                        <p className="text-xs text-gray-500 mt-4 max-w-md">
                            Le modèle 'Depth-Anything' (40MB) s'exécute localement sur votre processeur via WebAssembly.
                        </p>
                    </div>
                )}
            </div>
        )}

        {status === "done" && image && depthMap && (
            <Canvas camera={{ position: [0, 5, 8], fov: 50 }}>
                <color attach="background" args={["#0a0a0a"]} />
                <ambientLight intensity={0.5} />
                <directionalLight position={[10, 10, 5]} intensity={1} />
                
                <DepthPlane imageMap={image} depthMap={depthMap} />
                
                <OrbitControls autoRotate autoRotateSpeed={0.5} />
                <gridHelper args={[20, 20, 0xffffff, 0x222222]} position={[0, -2, 0]} />
            </Canvas>
        )}

        {status === "done" && (
            <button 
                onClick={() => { setStatus("ready"); setImage(null); setDepthMap(null); }}
                className="absolute bottom-10 left-1/2 -translate-x-1/2 z-20 bg-white text-black px-6 py-3 rounded-full font-bold hover:scale-105 transition shadow-lg shadow-blue-500/20"
            >
                Nouvelle Image
            </button>
        )}
      </div>
    </div>
  );
}