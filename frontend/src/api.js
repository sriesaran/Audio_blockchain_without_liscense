import axios from 'axios';

const API_URL = 'http://127.0.0.1:8000';

// --- AUTH ---
export const signupAPI = async (username, password) => {
  const formData = new FormData();
  formData.append('username', username);
  formData.append('password', password);
  return axios.post(`${API_URL}/signup`, formData);
};

export const loginAPI = async (username, password) => {
  const formData = new FormData();
  formData.append('username', username);
  formData.append('password', password);
  const response = await axios.post(`${API_URL}/login`, formData);
  return response.data; // Returns {user_id, username}
};

export const fetchUserSongs = async (userId) => {
  const response = await axios.get(`${API_URL}/my-songs/${userId}`);
  return response.data;
};

// --- CORE ---
export const registerAudioAPI = async (file, audioId, userId, ownerName) => {
  const formData = new FormData();
  formData.append('file', file);
  formData.append('audio_id', audioId);
  formData.append('user_id', userId);
  formData.append('owner_name', ownerName); // Send owner name too

  const response = await axios.post(`${API_URL}/register`, formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return response.data;
};

export const verifyAudioAPI = async (file) => {
  const formData = new FormData();
  formData.append('file', file);
  const response = await axios.post(`${API_URL}/verify`, formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return response.data;
};