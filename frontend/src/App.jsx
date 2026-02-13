import { useState, useEffect } from "react";
import axios from "axios";
import { registerAudioAPI, verifyAudioAPI, loginAPI, signupAPI } from "./api";
import { Upload, CheckCircle, AlertTriangle, FileAudio, LogOut, User, Music, Lock, Shield } from "lucide-react";
import './App.css';

function App() {
  const [user, setUser] = useState(null); 
  const [screen, setScreen] = useState("login"); 
  
  // Auth Inputs
  const [authMode, setAuthMode] = useState("login");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");

  // App Inputs
  const [file, setFile] = useState(null);
  const [matchData, setMatchData] = useState(null);
  const [resultStatus, setResultStatus] = useState("idle"); 
  
  // Register Inputs
  const [audioId, setAudioId] = useState("");     
  const [customOwner, setCustomOwner] = useState(""); 
  const [genre, setGenre] = useState("");           
  const [description, setDescription] = useState(""); 
  const [userSongs, setUserSongs] = useState([]);

  // --- HELPER: GENERATE UNIQUE ID ---
  const generateUniqueId = () => {
    const unique = "SONG-" + Date.now().toString().slice(-6) + "-" + Math.floor(Math.random() * 1000);
    setAudioId(unique);
  };

  useEffect(() => {
    if (resultStatus === "nomatch") {
      generateUniqueId();
      // Pre-fill if empty, but allow edit
      if (user && customOwner === "") setCustomOwner(user.username);
    }
  }, [resultStatus, user]);

  // --- HANDLERS ---
  const handleAuth = async () => {
    try {
      if (authMode === "signup") {
        await signupAPI(username, password);
        alert("Account created! Please login.");
        setAuthMode("login");
      } else {
        const data = await loginAPI(username, password);
        setUser(data);
        setScreen("home");
      }
    } catch (e) {
      alert("Authentication failed.");
    }
  };

  const loadProfile = async () => {
      setScreen("profile");
      // Ideally fetch songs here
  }

  const handleAnalyze = async () => {
    if (!file) return;
    setResultStatus("analyzing");
    try {
      const data = await verifyAudioAPI(file);
      if (data.status === "MATCH_FOUND") {
        setMatchData(data);
        setResultStatus("match");
      } else {
        setResultStatus("nomatch");
      }
    } catch (e) {
      alert("Verification Error");
      setResultStatus("idle");
    }
  };

  const handleRegister = async () => {
    if (!audioId || !file || !genre || !customOwner) {
      alert("Please fill in Owner Name and Genre!");
      return;
    }

    const formData = new FormData();
    formData.append("audio_id", audioId);
    formData.append("user_id", user.user_id);
    formData.append("owner_name", customOwner);
    formData.append("genre", genre);
    formData.append("description", description);
    formData.append("file", file);

    try {
      const response = await axios.post("http://localhost:8000/register", formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });

      if (response.data.status === "Registered") {
        setResultStatus("success");
      }
    } catch (error) {
      alert("Registration failed.");
    }
  };

  // --- NAVBAR COMPONENT ---
  const Navbar = () => (
    <nav className="navbar">
      <div className="logo"><Shield size={24} color="#2563eb"/> AudioShield</div>
      <div className="nav-links">
        <button onClick={() => setScreen("home")} className={screen==="home"?"secondary-btn active":"secondary-btn"}>Home</button>
        <button onClick={loadProfile} className={screen==="profile"?"secondary-btn active":"secondary-btn"}>My Profile</button>
        <button onClick={() => setUser(null)} className="logout-btn"><LogOut size={14}/> Logout</button>
      </div>
    </nav>
  );

  // ===================== LOGIN SCREEN =====================
  if (!user) {
    return (
      <div className="auth-container">
        <div className="auth-card">
          <div style={{marginBottom: '20px'}}>
             <Shield size={50} color="#2563eb" />
          </div>
          
          <p>{authMode === "login" ? "Secure your audio copyrights" : "Join the creators network"}</p>
          
          <div className="input-group">
            <input placeholder="Username" onChange={e => setUsername(e.target.value)} />
          </div>
          <div className="input-group">
            <input type="password" placeholder="Password" onChange={e => setPassword(e.target.value)} />
          </div>
          
          <button className="primary-btn" onClick={handleAuth}>
            {authMode === "login" ? "Login to Dashboard" : "Create Account"}
          </button>
          
          <p className="text-btn" style={{cursor:'pointer'}} onClick={() => setAuthMode(authMode==="login"?"signup":"login")}>
            {authMode === "login" ? "Don't have an account? Sign Up" : "Back to Login"}
          </p>
        </div>
      </div>
    );
  }

  // ===================== PROFILE SCREEN =====================
  if (screen === "profile") {
    return (
      <div className="app-layout">
        <Navbar />
        <div className="content-container">
          <div className="card">
            <div style={{marginBottom: '20px'}}>
              <div style={{background: '#eff6ff', width: 80, height: 80, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto'}}>
                <User size={40} color="#2563eb"/>
              </div>
            </div>
            <h2>{user.username}</h2>
            <p className="badge" style={{display:'inline-block', marginBottom: '20px'}}>Verified Creator</p>
            
            <h3 style={{textAlign: 'left', marginTop: '20px', fontSize: '1.1rem'}}><Music size={16}/> Registered Assets</h3>
            {userSongs.length === 0 ? <p style={{marginTop: '20px'}}>No songs registered yet.</p> : (
              <ul className="song-list">
                {userSongs.map((s, i) => (
                  <li key={i}>
                    <span>{s.audio_id}</span>
                    <span className="badge">Secured</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    );
  }

  // ===================== HOME DASHBOARD =====================
  return (
    <div className="app-layout">
      <Navbar />
      <div className="content-container">
        
        {/* STEP 1: UPLOAD */}
        {resultStatus === "idle" && (
          <div className="card">
            <h2>Audio Verification</h2>
            <p>Upload your audio file to check for existing copyrights or to mint a new asset.</p>
            
            <div className="upload-area">
              <input type="file" id="file" onChange={e => setFile(e.target.files[0])} hidden />
              <label htmlFor="file" style={{cursor: 'pointer'}}>
                <Upload size={48} color={file ? "#10b981" : "#94a3b8"} style={{marginBottom: '10px'}}/>
                <p style={{marginBottom: 0, fontWeight: 500}}>
                  {file ? file.name : "Click to select MP3/WAV"}
                </p>
                <p style={{fontSize: '0.8rem', color: '#94a3b8', marginBottom: 0}}>Max file size 10MB</p>
              </label>
            </div>
            
            <button className="primary-btn" onClick={handleAnalyze} disabled={!file}>
              {file ? "Analyze Audio Fingerprint" : "Select File First"}
            </button>
          </div>
        )}

        {/* STEP 2: ANALYZING */}
        {resultStatus === "analyzing" && (
          <div className="card">
            <div className="spinner"></div>
            <h3>Scanning Ledger</h3>
            <p>Comparing audio fingerprint against the blockchain database...</p>
          </div>
        )}

        {/* STEP 3: MATCH FOUND */}
        {resultStatus === "match" && matchData && (
          <div className="card warning-border">
            <div className="status-icon warning"><AlertTriangle size={40}/></div>
            <h2>Copyright Match Found</h2>
            <p>This audio fingerprint already exists in our registry.</p>
            
            <div className="data-box">
              <p><strong>Owner:</strong> {matchData.metadata.owner_name}</p>
              <p><strong>ID:</strong> {matchData.metadata.audio_id}</p>
              <p><strong>Genre:</strong> {matchData.metadata.genre}</p>
            </div>
            
            <button className="secondary-btn" onClick={() => {setFile(null); setResultStatus("idle")}}>
              Scan Another File
            </button>
          </div>
        )}

        {/* STEP 4: REGISTER FORM */}
        {resultStatus === "nomatch" && (
          <div className="card success-border">
            <div className="status-icon success"><CheckCircle size={40}/></div>
            <h2>No Match Found</h2>
            <p>This content is original. Fill in the details below to mint it.</p>
            
            <div style={{textAlign: 'left'}}>
                
                {/* 1. AUTO ID */}
                <div className="input-group">
                  <label className="input-label">Asset ID (Auto-Generated)</label>
                  <div className="read-only-box">
                    <Lock size={14} style={{marginRight:8}}/> {audioId}
                  </div>
                </div>

                {/* 2. OWNER */}
                <div className="input-group">
                  <label className="input-label">Rights Holder Name</label>
                  <input 
                      placeholder="e.g. Band Name or Artist Name" 
                      value={customOwner}
                      onChange={e => setCustomOwner(e.target.value)} 
                  />
                </div>
                
                {/* 3. GENRE */}
                <div className="input-group">
                  <label className="input-label">Genre</label>
                  <input 
                      placeholder="e.g. Pop, Cinematic, Lo-Fi" 
                      value={genre}
                      onChange={e => setGenre(e.target.value)} 
                  />
                </div>

                {/* 4. DESCRIPTION */}
                <div className="input-group">
                  <label className="input-label">Description (Optional)</label>
                  <textarea 
                      placeholder="Add notes about this track..." 
                      value={description}
                      onChange={e => setDescription(e.target.value)}
                  />
                </div>

                <div className="file-info" style={{marginBottom: '20px', fontSize: '0.85rem', color:'#64748b'}}>
                  <FileAudio size={14} style={{verticalAlign: 'middle', marginRight: '5px'}}/> 
                  File to Mint: <strong>{file?.name}</strong>
                </div>
            </div>
            
            <div style={{display: 'flex', gap: '10px'}}>
               <button className="secondary-btn" onClick={() => setResultStatus("idle")}>Cancel</button>
               <button className="primary-btn" onClick={handleRegister}>Mint Asset</button>
            </div>
          </div>
        )}

        {/* STEP 5: SUCCESS */}
        {resultStatus === "success" && (
          <div className="card">
            <div className="status-icon success"><CheckCircle size={50}/></div>
            <h2>Registration Successful!</h2>
            <p>Your audio asset has been minted to the blockchain and is now secured.</p>
            <button className="primary-btn" onClick={() => {setFile(null); setResultStatus("idle")}}>
              Return to Dashboard
            </button>
          </div>
        )}

      </div>
    </div>
  );
}

export default App;