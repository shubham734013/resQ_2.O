import type {AmbulanceRequest,Driver,DriverTripDetails,Pagination,Trip} from '../types/ambulanceOperations';
import { API_BASE_URL as API_BASE, authenticatedFetch } from './apiConfig';
export class AmbulanceDriverApiError extends Error{readonly status:number;readonly code:string;constructor(status:number,code:string,message:string){super(message);this.name='AmbulanceDriverApiError';this.status=status;this.code=code}}
async function request<T>(path:string,init:RequestInit={}):Promise<T>{const response=await authenticatedFetch(`${API_BASE}${path}`,{...init,headers:{'Content-Type':'application/json',...(init.headers??{})}});const payload:unknown=await response.json().catch(()=>null);if(!response.ok){const error=payload&&typeof payload==='object'&&'error'in payload?(payload as {error?:{code?:string;message?:string}}).error:undefined;throw new AmbulanceDriverApiError(response.status,error?.code??'REQUEST_FAILED',error?.message??'The driver request failed.')}if(!payload||typeof payload!=='object'||!('data'in payload))throw new AmbulanceDriverApiError(response.status,'INVALID_RESPONSE','Invalid server response');return(payload as {data:T}).data}
const qs=(p:Record<string,unknown>)=>{const s=new URLSearchParams();Object.entries(p).forEach(([k,v])=>{if(v!==undefined&&v!=='')s.set(k,String(v))});const x=s.toString();return x?`?${x}`:''};
export interface DriverDutyStatus {
  status: 'ONLINE' | 'OFFLINE' | 'BUSY';
  isOnDuty?: boolean;
  dutyState: 'OFF_DUTY' | 'AVAILABLE' | 'BUSY';
  updatedAt: string;
  accountStatus: string;
  licenseVerificationStatus: string;
  providerStatus: { accountStatus: string; verificationStatus: string } | null;
  assignedAmbulance: null | { id: string; registrationNumber: string; vehicleNumber: string; ambulanceType: string; status: string; accountStatus: string; verificationStatus: string };
  location: null | { latitude: number; longitude: number; accuracyMeters?: number; updatedAt?: string; freshness: 'FRESH' | 'STALE'; coordinatesAreLive: boolean };
  activeTrip: null | { id: string; status: string; emergencyRequestId: string; ambulanceId: string };
  trackingIntervalMs: number;
  staleAfterMs: number;
  canStartDuty: boolean;
  canEndDuty: boolean;
  hasActiveDispatchOffer?: boolean;
}
export interface DriverDutyLocationInput { latitude: number; longitude: number; accuracy: number; timestamp: number; }
export interface DispatchOffer {
  dispatchJobId: string;
  attemptId: string;
  deadlineAt: string;
  request?: { id: string; requestCode: string; situationType: string; category: string; pickup: { latitude: number; longitude: number; label: string } };
  hospital?: { id: string; name: string; address?: string; city?: string; phone?: string; latitude?: number; longitude?: number };
  route?: { source: 'DRIVING' | 'STRAIGHT_LINE_FALLBACK'; distanceMeters: number; etaSeconds?: number };
}
export interface DispatchOfferAcceptance {
  dispatchJobId: string;
  tripId: string;
  emergencyRequestId: string;
  hospitalId: string;
  requestCode: string;
  status: 'ACCEPTED';
  duplicate?: boolean;
  etaMinutes?: number;
  routeSource: 'DRIVING' | 'STRAIGHT_LINE_FALLBACK';
}
export interface DriverAlertSettings {
  loudEmergencyAlerts: boolean;
  gpsHighAccuracy: boolean;
  autoSpeakTurnInstructions: boolean;
  hapticFeedbackOnOffer: boolean;
}
export const ambulanceDriverApi={
getProfile:()=>request<Driver>('/ambulance-driver/profile'),
updateProfile:(body:unknown)=>request<Driver>('/ambulance-driver/profile',{method:'PATCH',body:JSON.stringify(body)}),
getStatus:()=>request<DriverDutyStatus>('/ambulance-driver/duty'),
getDutyStatus:()=>request<DriverDutyStatus>('/ambulance-driver/duty'),
startDuty:(body:DriverDutyLocationInput)=>request<{status:'ONLINE';dutyState:'AVAILABLE';ambulanceId:string;locationUpdatedAt:string;trackingIntervalMs:number;staleAfterMs:number}>('/ambulance-driver/duty/start',{method:'POST',body:JSON.stringify(body)}),
endDuty:()=>request<{status:'OFFLINE';dutyState:'OFF_DUTY';alreadyOffDuty:boolean;updatedAt:string}>('/ambulance-driver/duty/end',{method:'POST'}),
toggleDuty:(body:{isOnDuty:boolean;latitude?:number;longitude?:number;accuracy?:number;timestamp?:string})=>request<DriverDutyStatus>('/ambulance-driver/duty/toggle',{method:'POST',body:JSON.stringify(body)}),
updateLocation:(body:DriverDutyLocationInput)=>request<{ambulanceId:string;driverId:string;latitude:number;longitude:number;locationUpdatedAt:string;sourceTimestamp:string;freshness:'FRESH';coordinatesAreLive:boolean;accuracyMeters:number;dutyState:'AVAILABLE'|'BUSY'}>('/ambulance-driver/location',{method:'PATCH',body:JSON.stringify(body),signal:AbortSignal.timeout(10000)}),
updateStatus:(status:string)=>request<DriverDutyStatus>('/ambulance-driver/status',{method:'PATCH',body:JSON.stringify({status})}),
getRequests:(p:Record<string,unknown>={})=>request<{items:AmbulanceRequest[];pagination:Pagination}>(`/ambulance-driver/requests${qs(p)}`),
getDispatchOffers:()=>request<DispatchOffer[]>('/ambulance-driver/dispatch-offers'),
acceptDispatchOffer:(id:string)=>request<DispatchOfferAcceptance>(`/ambulance-driver/dispatch-offers/${encodeURIComponent(id)}/accept`,{method:'POST'}),
rejectDispatchOffer:(id:string)=>request<{dispatchJobId:string;status:'REJECTED';reassignmentQueued:boolean}>(`/ambulance-driver/dispatch-offers/${encodeURIComponent(id)}/reject`,{method:'POST'}),
getRequest:(id:string)=>request<AmbulanceRequest>(`/ambulance-driver/requests/${encodeURIComponent(id)}`),
acceptRequest:(id:string)=>request<Trip>(`/ambulance-driver/requests/${encodeURIComponent(id)}/accept`,{method:'POST'}),
rejectRequest:(id:string)=>request<AmbulanceRequest>(`/ambulance-driver/requests/${encodeURIComponent(id)}/reject`,{method:'POST'}),
getTrips:(p:Record<string,unknown>={})=>request<{items:Trip[];pagination:Pagination}>(`/ambulance-driver/trips${qs(p)}`),
getTrip:(id:string)=>request<DriverTripDetails>(`/ambulance-driver/trips/${encodeURIComponent(id)}`),
arrivedPickup:(id:string)=>request<Trip>(`/ambulance-driver/trips/${encodeURIComponent(id)}/arrived-pickup`,{method:'POST'}),
patientPickedUp:(id:string,body?:{otp?:string;overrideReason?:string})=>request<Trip>(`/ambulance-driver/trips/${encodeURIComponent(id)}/patient-picked-up`,{method:'POST',body:body?JSON.stringify(body):undefined}),
arrivedHospital:(id:string)=>request<Trip>(`/ambulance-driver/trips/${encodeURIComponent(id)}/arrived-hospital`,{method:'POST'}),
completeTrip:(id:string,body?:{postTripTurnover?:boolean;idempotencyKey?:string})=>request<Trip>(`/ambulance-driver/trips/${encodeURIComponent(id)}/complete`,{method:'POST',body:body?JSON.stringify(body):undefined}),
tripException:(id:string,body:{outcome:string;reason:string;diversionHospitalId?:string;idempotencyKey?:string})=>request<Trip>(`/ambulance-driver/trips/${encodeURIComponent(id)}/exception`,{method:'POST',body:JSON.stringify(body)}),
toggleBreak:(body:{onBreak:boolean;reason?:string})=>request<{driverId:string;availabilityStatus:string;ambulanceStatus:string|null;updatedAt:string}>('/ambulance-driver/break',{method:'POST',body:JSON.stringify(body)}),
updateReadiness:(body:{status:string;reason?:string})=>request<{driverId:string;ambulanceId:string;availabilityStatus:string;ambulanceStatus:string;reason:string|null;updatedAt:string}>('/ambulance-driver/readiness',{method:'POST',body:JSON.stringify(body)}),
getShifts:()=>request<{activeShift:Record<string,unknown>|null;shifts:Array<Record<string,unknown>>;totalCompletedHours:number}>('/ambulance-driver/shifts'),
getInspections:()=>request<{items:Array<Record<string,unknown>>}>('/ambulance-driver/inspections'),
submitInspection:(body:{inspectionType:'PRE_DUTY'|'POST_TRIP'|'PERIODIC';items:Array<{key:string;label:string;passed:boolean;safetyCritical:boolean;notes?:string}>;fuelLevelPercent?:number;odometerKm?:number;issueSummary?:string;photoUrls?:string[]})=>request<Record<string,unknown>>('/ambulance-driver/inspections',{method:'POST',body:JSON.stringify(body)}),
getIncidents:()=>request<{items:Array<Record<string,unknown>>}>('/ambulance-driver/incidents'),
reportIncident:(body:{category:string;severity?:'HIGH'|'CRITICAL';description?:string;latitude?:number;longitude?:number;requestReassignment?:boolean})=>request<Record<string,unknown>>('/ambulance-driver/incidents',{method:'POST',body:JSON.stringify(body)}),
getDocuments:()=>request<{license:{licenseNumber:string;verificationStatus:string;expiresAt:string|null};documents:Array<Record<string,unknown>>}>('/ambulance-driver/documents'),
submitDocument:(body:{documentType:string;title:string;documentNumber:string;issuedAt?:string;expiresAt?:string;fileUrl?:string})=>request<Record<string,unknown>>('/ambulance-driver/documents',{method:'POST',body:JSON.stringify(body)}),
getAmbulanceOverview:()=>request<{driverId?:string;ambulance:Record<string,unknown>|null;logs:Array<Record<string,unknown>>;inspections:Array<Record<string,unknown>>}>('/ambulance-driver/ambulance'),
createAmbulanceLog:(body:{logType:string;title:string;details?:string;quantity?:number;unit?:string;costInr?:number;odometerKm?:number;fuelLevelPercent?:number;expiresAt?:string;severity?:'LOW'|'MEDIUM'|'HIGH'|'CRITICAL';resolved?:boolean})=>request<Record<string,unknown>>('/ambulance-driver/ambulance/logs',{method:'POST',body:JSON.stringify(body)}),
getAnalytics:(days=30)=>request<{periodDays:number;completedTrips:number;totalTrips:number;dispatchAcknowledgmentRate:number;avgResponseTimeSeconds:number;avgPickupWaitSeconds:number;avgHandoverDurationSeconds:number|null;totalDutyHours:number;gpsReliabilityPercent:number;readinessCompliancePercent:number;reportedIncidents:number;availabilityHistory:Array<{status:string;changedAt:string;reason?:string}>}>(`/ambulance-driver/analytics?days=${days}`),
getSettings:()=>request<DriverAlertSettings>('/ambulance-driver/settings'),
updateSettings:(body:Partial<DriverAlertSettings>)=>request<DriverAlertSettings>('/ambulance-driver/settings',{method:'PATCH',body:JSON.stringify(body)}),
};
