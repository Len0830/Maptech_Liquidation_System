import axios from "axios";
const API_URL = import.meta.env.VITE_API_URL || "http://127.0.0.1:8000/api";
export const tokens = {
  get access(){ return localStorage.getItem("maptech_access"); },
  get refresh(){ return localStorage.getItem("maptech_refresh"); },
  set(data){ if(data.access) localStorage.setItem("maptech_access",data.access); if(data.refresh) localStorage.setItem("maptech_refresh",data.refresh); },
  clear(){ localStorage.removeItem("maptech_access"); localStorage.removeItem("maptech_refresh"); }
};
const api = axios.create({baseURL:API_URL});
api.interceptors.request.use(config => {
  if(tokens.access) config.headers.Authorization = `Bearer ${tokens.access}`;
  return config;
});
let refreshing = null;
api.interceptors.response.use(r=>r, async error=>{
  const original = error.config;
  if(error.response?.status===401 && !original?._retry && !original?.url?.includes("/auth/login/") && tokens.refresh){
    original._retry = true;
    try {
      refreshing ||= axios.post(`${API_URL}/auth/refresh/`,{refresh:tokens.refresh}).finally(()=>refreshing=null);
      const {data}=await refreshing;
      tokens.set(data);
      original.headers.Authorization=`Bearer ${data.access}`;
      return api(original);
    } catch { tokens.clear(); }
  }
  return Promise.reject(error);
});
export default api;
