import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { authApi, AuthApiError } from '../services/authApi';
import type { AmbulanceDriverRegistrationRequest, AuthState, AuthUser, HospitalRegistrationRequest, HospitalStaffLoginRequest, LoginRequest, SocialAuthRequest, UserRegistrationRequest, UserRole } from '../types/auth';

interface AuthContextValue extends AuthState {
  role: UserRole | null;
  login:(input:LoginRequest)=>Promise<AuthUser>;
  loginHospitalStaff:(input:HospitalStaffLoginRequest)=>Promise<
    | {mfaRequired:true;mfaToken:string;user:{email:string;name:string;role:'HOSPITAL';staffRole:string}}
    | {mfaRequired:false;user:AuthUser}
  >;
  verifyHospitalStaffMfaLogin:(input:{mfaToken:string;code:string})=>Promise<AuthUser>;
  socialLogin:(provider:'google'|'microsoft',input:SocialAuthRequest)=>Promise<AuthUser>;
  register:{user:(input:UserRegistrationRequest)=>Promise<AuthUser>;hospital:(input:HospitalRegistrationRequest)=>Promise<AuthUser>;ambulanceDriver:(input:AmbulanceDriverRegistrationRequest)=>Promise<AuthUser>};
  logout:()=>Promise<void>;
  refreshUser:()=>Promise<AuthUser|null>;
}
const AuthContext=createContext<AuthContextValue|null>(null);
const getUserFromResponse=(response:{data:{user:AuthUser}}):AuthUser=>response.data.user;
const HAS_SESSION_KEY = 'resq_has_session';

let sharedRefreshPromise: Promise<AuthUser | null> | null = null;

export const AuthProvider=({children}:{children:ReactNode})=>{
  const queryClient = useQueryClient();
  const [state,setState]=useState<AuthState>({user:null,isAuthenticated:false,isLoading:true});
  // A late startup /auth/me response must not overwrite a newer successful login.
  const authOperationVersion=useRef(0);
  const setAuthenticatedUser=useCallback((user:AuthUser|null)=>{
    if (user) {
      try { localStorage.setItem(HAS_SESSION_KEY, 'true'); } catch { /* ignore */ }
    } else {
      try { localStorage.removeItem(HAS_SESSION_KEY); } catch { /* ignore */ }
    }
    setState({user,isAuthenticated:user!==null,isLoading:false});
  },[]);
  const refreshUser=useCallback(async():Promise<AuthUser|null>=>{
    if (sharedRefreshPromise) {
      return sharedRefreshPromise;
    }
    const operationVersion=++authOperationVersion.current;
    sharedRefreshPromise = (async () => {
      try{
        const user=(await authApi.me()).data;
        if(operationVersion===authOperationVersion.current)setAuthenticatedUser(user);
        return user;
      }catch(error){
        if(!(error instanceof AuthApiError)||error.status!==401){
          if(operationVersion===authOperationVersion.current)setAuthenticatedUser(null);
          return null;
        }
        try{
          const user=getUserFromResponse(await authApi.refresh());
          if(operationVersion===authOperationVersion.current)setAuthenticatedUser(user);
          return user;
        }catch{
          if(operationVersion===authOperationVersion.current)setAuthenticatedUser(null);
          return null;
        }
      }finally{
        sharedRefreshPromise = null;
      }
    })();
    return sharedRefreshPromise;
  },[setAuthenticatedUser]);
  useEffect(()=>{
    let hasSession = false;
    try {
      hasSession = localStorage.getItem(HAS_SESSION_KEY) === 'true';
    } catch {
      hasSession = false;
    }

    if (hasSession) {
      void refreshUser().catch(() => undefined);
    } else {
      setState({ user: null, isAuthenticated: false, isLoading: false });
    }
  },[refreshUser]);
  const login=useCallback(async(input:LoginRequest)=>{
    const operationVersion=++authOperationVersion.current;
    try{
      const user=getUserFromResponse(await authApi.login(input));
      queryClient.clear();
      if(operationVersion===authOperationVersion.current)setAuthenticatedUser(user);
      return user;
    }catch(error){
      if(operationVersion===authOperationVersion.current)setAuthenticatedUser(null);
      throw error;
    }
  },[queryClient,setAuthenticatedUser]);
  const loginHospitalStaff=useCallback(async(input:HospitalStaffLoginRequest)=>{
    const operationVersion=++authOperationVersion.current;
    try{
      const response=await authApi.hospitalStaffLogin(input);
      if ('mfaRequired' in response.data) {
        queryClient.clear();
        if(operationVersion===authOperationVersion.current)setAuthenticatedUser(null);
        return response.data;
      }
      const user=response.data.user as AuthUser;
      queryClient.clear();
      if(operationVersion===authOperationVersion.current)setAuthenticatedUser(user);
      return {mfaRequired:false as const,user};
    }catch(error){
      if(operationVersion===authOperationVersion.current)setAuthenticatedUser(null);
      throw error;
    }
  },[queryClient,setAuthenticatedUser]);
  const verifyHospitalStaffMfaLogin=useCallback(async(input:{mfaToken:string;code:string})=>{
    const operationVersion=++authOperationVersion.current;
    try{
      const user=getUserFromResponse(await authApi.verifyHospitalStaffMfaLogin(input));
      queryClient.clear();
      if(operationVersion===authOperationVersion.current)setAuthenticatedUser(user);
      return user;
    }catch(error){
      if(operationVersion===authOperationVersion.current)setAuthenticatedUser(null);
      throw error;
    }
  },[queryClient,setAuthenticatedUser]);
  const socialLogin=useCallback(async(provider:'google'|'microsoft',input:SocialAuthRequest)=>{
    const operationVersion=++authOperationVersion.current;
    try{
      const user=getUserFromResponse(await authApi.socialLogin(provider,input));
      queryClient.clear();
      if(operationVersion===authOperationVersion.current)setAuthenticatedUser(user);
      return user;
    }catch(error){
      if(operationVersion===authOperationVersion.current)setAuthenticatedUser(null);
      throw error;
    }
  },[queryClient,setAuthenticatedUser]);
  const logout=useCallback(async()=>{
    const operationVersion=++authOperationVersion.current;
    try{await authApi.logout();}
    finally{
      if(operationVersion===authOperationVersion.current){queryClient.clear();setAuthenticatedUser(null);}
    }
  },[queryClient,setAuthenticatedUser]);
  const registerUser=useCallback(async(input:UserRegistrationRequest)=>{
    const operationVersion=++authOperationVersion.current;
    try{
      const res=await authApi.registerUser(input);
      const user=(res.data as AuthUser & {user?:AuthUser}).user??res.data;
      queryClient.clear();
      if(operationVersion===authOperationVersion.current)setAuthenticatedUser(user);
      return user;
    }catch(error){
      if(operationVersion===authOperationVersion.current)setAuthenticatedUser(null);
      throw error;
    }
  },[queryClient,setAuthenticatedUser]);
  const registerHospital=useCallback(async(input:HospitalRegistrationRequest)=>(await authApi.registerHospital(input)).data,[]);
  const registerAmbulanceDriver=useCallback(async(input:AmbulanceDriverRegistrationRequest)=>(await authApi.registerAmbulanceDriver(input)).data,[]);
  const value=useMemo<AuthContextValue>(()=>({...state,role:state.user?.role??null,login,loginHospitalStaff,verifyHospitalStaffMfaLogin,socialLogin,register:{user:registerUser,hospital:registerHospital,ambulanceDriver:registerAmbulanceDriver},logout,refreshUser}),[state,login,loginHospitalStaff,verifyHospitalStaffMfaLogin,socialLogin,registerUser,registerHospital,registerAmbulanceDriver,logout,refreshUser]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};
// eslint-disable-next-line react-refresh/only-export-components
export const useAuth=():AuthContextValue=>{const context=useContext(AuthContext);if(!context)throw new Error('useAuth must be used within AuthProvider');return context;};
