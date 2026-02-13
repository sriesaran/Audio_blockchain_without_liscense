import os
import pickle
import hashlib
import numpy as np
import librosa
import bcrypt
from scipy.ndimage import maximum_filter # New math library
from fastapi import FastAPI, UploadFile, File, Form, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pymongo import MongoClient
from bson.binary import Binary


# 1. CONFIGURATION

app = FastAPI()

# Audio Fingerprinting Config 
SR = 22050
N_FFT = 2048
HOP_LENGTH = 512
PEAK_NEIGHBORHOOD_SIZE = 30
FAN_VALUE = 5
MIN_HASH_TIME_DELTA = 0
MAX_HASH_TIME_DELTA = 200

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000", "http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# 2. DATABASE (MongoDB)
client = MongoClient("mongodb://localhost:27017/")
db = client["copyright_db"] 
users_col = db["users"]
songs_col = db["songs"]


# 3. FINGERPRINTING LOGIC 

def audio_to_spectrogram(file_path):
    """Converts audio to a spectrogram (visual representation)"""
    y, sr = librosa.load(file_path, sr=SR, mono=True)
    S = np.abs(librosa.stft(y, n_fft=N_FFT, hop_length=HOP_LENGTH))
    return librosa.amplitude_to_db(S)

def extract_peaks(S_db):
    """Finds the brightest 'stars' (peaks) in the spectrogram"""
    threshold = np.mean(S_db) + 20
    local_max = maximum_filter(S_db, size=PEAK_NEIGHBORHOOD_SIZE) == S_db
    peaks = np.where(local_max & (S_db > threshold))
    return list(zip(peaks[0], peaks[1]))

def generate_hashes(peaks):
    """Connects peaks to create unique fingerprints"""
    fingerprints = []
    for i in range(len(peaks)):
        for j in range(1, FAN_VALUE):
            if i + j < len(peaks):
                f1, t1 = peaks[i]
                f2, t2 = peaks[i + j]

                delta_t = t2 - t1
                if MIN_HASH_TIME_DELTA <= delta_t <= MAX_HASH_TIME_DELTA:
                    # Create a unique hash for this pair of points
                    raw = f"{f1}|{f2}|{delta_t}"
                    h = hashlib.sha1(raw.encode()).hexdigest()
                    fingerprints.append((h, t1)) 
    return fingerprints

def generate_file_hash(file_path):
    """SHA-256 for Blockchain Integrity"""
    sha256_hash = hashlib.sha256()
    with open(file_path, "rb") as f:
        for byte_block in iter(lambda: f.read(4096), b""):
            sha256_hash.update(byte_block)
    return "0x" + sha256_hash.hexdigest()

def get_password_hash(password):
    pwd_bytes = password.encode('utf-8')
    salt = bcrypt.gensalt()
    return bcrypt.hashpw(pwd_bytes, salt).decode('utf-8')

def verify_password(plain, hashed):
    return bcrypt.checkpw(plain.encode('utf-8'), hashed.encode('utf-8'))


# 4. AUTH ROUTES

@app.post("/signup")
def signup(username: str = Form(...), password: str = Form(...)):
    if users_col.find_one({"username": username}):
        raise HTTPException(status_code=400, detail="Username already exists")
    users_col.insert_one({"username": username, "password": get_password_hash(password)})
    return {"status": "success", "username": username}

@app.post("/login")
def login(username: str = Form(...), password: str = Form(...)):
    user = users_col.find_one({"username": username})
    if not user or not verify_password(password, user["password"]):
        raise HTTPException(status_code=400, detail="Invalid credentials")
    return {"status": "success", "user_id": str(user["_id"]), "username": user["username"]}

@app.get("/my-songs/{user_id}")
def get_user_songs(user_id: str):
    songs = songs_col.find({"user_id": user_id})
    return [{"audio_id": s["audio_id"], "owner_name": s["owner_name"], "genre": s.get("genre", "Unknown")} for s in songs]


# 5. COPYRIGHT ROUTES

@app.post("/register")
async def register_audio(
    audio_id: str = Form(...), 
    user_id: str = Form(...),
    owner_name: str = Form(...),
    genre: str = Form(...),          
    description: str = Form(None),   
    file: UploadFile = File(...)
):
    if songs_col.find_one({"audio_id": audio_id}):
        raise HTTPException(status_code=400, detail="Audio ID already taken")

    temp_filename = f"temp_{file.filename}"
    with open(temp_filename, "wb") as buffer:
        buffer.write(await file.read())

    try:
        # 1. Generate Spectrogram Fingerprints 
        S_db = audio_to_spectrogram(temp_filename)
        peaks = extract_peaks(S_db)
        hashes = generate_hashes(peaks) 

        # 2. Generate Blockchain Hash 
        digital_signature = generate_file_hash(temp_filename)
        
        # 3. Store in MongoDB
        songs_col.insert_one({
            "audio_id": audio_id,
            "user_id": user_id,
            "owner_name": owner_name,
            "genre": genre,
            "description": description,
            "fingerprint": [h for h, t in hashes],# Store the smart hashes
            "blockchain_hash": digital_signature, 
            "timestamp": os.path.getmtime(temp_filename)
        })
        
        return {
            "status": "Registered", 
            "audio_id": audio_id, 
            "hash": digital_signature,
            "message": f"Successfully registered '{audio_id}' as {genre}"
        }
    finally:
        if os.path.exists(temp_filename):
            os.remove(temp_filename)

@app.post("/verify")
async def verify_audio(file: UploadFile = File(...)):
    print(f"\n--- VERIFYING: {file.filename} ---")

    temp_filename = f"verify_{file.filename}"
    with open(temp_filename, "wb") as buffer:
        buffer.write(await file.read())

    try:
        # 1. Extract fingerprint from query audio
        S_db = audio_to_spectrogram(temp_filename)
        peaks = extract_peaks(S_db)

        # Limit hashes for speed
        query_hashes = generate_hashes(peaks)[:300]

        best_match = None
        best_score = 0

        # 2. Compare against all songs in DB
        all_songs = list(songs_col.find({}))

        for song in all_songs:

            # Convert DB hashes into set (FAST lookup)
            db_hashes = set(song["fingerprint"])

            match_count = 0

            # Count matching hashes
            for h, t_query in query_hashes:
                if h in db_hashes:
                    match_count += 1

            print(f"DEBUG: Comparing with {song['audio_id']} -> Score: {match_count}")

            # Track best match
            if match_count > best_score:
                best_score = match_count
                best_match = song

        # 3. Decision logic
        match_found = best_score >= 30

        if match_found and best_match:
            return {
                "status": "MATCH_FOUND",
                "match_score": best_score,
                "metadata": {
                    "audio_id": best_match["audio_id"],
                    "owner": best_match.get("user_id", "Unknown"),
                    "owner_name": best_match.get("owner_name", "Unknown"),
                    "genre": best_match.get("genre", "Unknown"),
                    "blockchain_hash": best_match.get("blockchain_hash", "No Hash")
                }
            }

        return {"status": "NO_MATCH", "score": best_score}

    finally:
        if os.path.exists(temp_filename):
            os.remove(temp_filename)


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)