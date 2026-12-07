import {createContext,useContext,useEffect,useState,useCallback} from "react";
import api,{tokens} from "../api/client";
const AuthContext=createContext(null);
export const useAuth=()=>useContext(AuthContext);
export function AuthProvider({children}){
 const [user,setUser]=useState(null),[loading,setLoading]=useState(true);
 useEffect(()=>{if(!tokens.access){setLoading(false);return;} api.get("/auth/me/").then(r=>setUser(r.data)).catch(()=>{tokens.clear();setUser(null);}).finally(()=>setLoading(false));},[]);
 const login=useCallback(async(username,password)=>{const {data}=await api.post("/auth/login/",{username,password});tokens.set(data);setUser(data.user);},[]);
 const logout=useCallback(async()=>{try{await api.post("/auth/logout/",{refresh:tokens.refresh});}catch{}tokens.clear();setUser(null);},[]);
 const refreshUser=useCallback(async()=>{const {data}=await api.get("/auth/me/");setUser(data);return data;},[]);
 return <AuthContext.Provider value={{user,loading,login,logout,refreshUser}}>{children}</AuthContext.Provider>;
}
