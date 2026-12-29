import bcrypt from 'bcrypt';
import { Types, type QueryFilter } from 'mongoose';
import { AmbulanceProviderModel, type AmbulanceProviderDocument } from '../models/AmbulanceProvider.js';
import { AmbulanceModel, type AmbulanceDocument } from '../models/Ambulance.js';
import { AmbulanceDriverModel, type AmbulanceDriverDocument } from '../models/AmbulanceDriver.js';
import { EmergencyRequestModel, type EmergencyRequestDocument } from '../models/EmergencyRequest.js';
import { DispatchJobModel } from '../models/DispatchJob.js';
import { TripModel, type TripDocument } from '../models/Trip.js';
import { HospitalPatientModel } from '../models/HospitalPatient.js';
import { HospitalModel } from '../models/Hospital.js';
import { broadcastEvent } from './realtimeService.js';
import { hospitalNotificationTypeForTripStatus, recordHospitalCoordinationEvent } from './hospitalCoordinationService.js';
import { AppError } from '../utils/AppError.js';
import type { z } from 'zod';
import type * as S from '../schemas/ambulance.js';
import type { AmbulanceStatus, DriverAvailabilityStatus, TripStatus, ProviderProfile, AmbulanceView, DriverView, RequestView, TripView } from '../types/ambulance.js';

type PageQuery={page:number;limit:number;sortOrder:'asc'|'desc'};
type AmbulanceQuery=z.infer<typeof S.providerAmbulanceQuerySchema>;
type DriverQuery=z.infer<typeof S.providerDriverQuerySchema>;
type RequestQuery=z.infer<typeof S.providerRequestQuerySchema>;
type TripQuery=z.infer<typeof S.providerTripQuerySchema>;
const oid=(id:string,name='id')=>{if(!Types.ObjectId.isValid(id))throw new AppError('INVALID_ID',`Invalid ${name}`,400);return new Types.ObjectId(id);};
const page=(items:unknown[],total:number,q:PageQuery)=>({items,pagination:{page:q.page,limit:q.limit,total,totalPages:total?Math.ceil(total/q.limit):0}});
const active=(status:string,code='ACCOUNT_NOT_ACTIVE')=>{if(status!=='ACTIVE')throw new AppError(code,'Account is not active',403);};
const verified=(status:string,code='ACCOUNT_NOT_VERIFIED')=>{if(status!=='VERIFIED')throw new AppError(code,'Account is not verified for operational use',403);};
const escape=(v:string)=>v.replace(/[.*+?^()|[\]\\]/g,'\\$&');
type IdDoc={_id:Types.ObjectId;createdAt:Date;updatedAt:Date};
type DriverSummary={_id:Types.ObjectId;fullName:string;phone:string;availabilityStatus:AmbulanceDriverDocument['availabilityStatus']};
const providerOut=(x:AmbulanceProviderDocument&IdDoc):ProviderProfile=>({id:String(x._id),name:x.name,registrationNumber:x.registrationNumber,email:x.email,phone:x.phone,address:x.address,city:x.city,state:x.state,country:x.country,latitude:x.latitude,longitude:x.longitude,serviceType:x.serviceType,verificationStatus:x.verificationStatus,accountStatus:x.accountStatus,createdAt:x.createdAt,updatedAt:x.updatedAt});
const ambulanceOut=(x:AmbulanceDocument&IdDoc,d:DriverSummary|null=null):AmbulanceView=>({id:String(x._id),registrationNumber:x.registrationNumber,vehicleNumber:x.vehicleNumber,providerId:String(x.providerId),ambulanceType:x.ambulanceType,capabilities:x.capabilities??[],currentStatus:x.currentStatus,currentLatitude:x.currentLatitude,currentLongitude:x.currentLongitude,serviceArea:x.serviceArea,verificationStatus:x.verificationStatus,accountStatus:x.accountStatus,assignedDriver:d?{id:String(d._id),fullName:d.fullName,phone:d.phone,availabilityStatus:d.availabilityStatus}:null,updatedAt:x.updatedAt});
const driverOut=(x:AmbulanceDriverDocument&IdDoc):DriverView=>({id:String(x._id),fullName:x.fullName,email:x.email,phone:x.phone,licenseNumber:x.licenseNumber,licenseVerificationStatus:x.licenseVerificationStatus,address:x.address,city:x.city,state:x.state,country:x.country,registeredLatitude:x.registeredLatitude,registeredLongitude:x.registeredLongitude,providerId:String(x.providerId),assignedAmbulanceId:x.assignedAmbulanceId?String(x.assignedAmbulanceId):undefined,availabilityStatus:x.availabilityStatus,isOnDuty:x.isOnDuty??(x.availabilityStatus!=='OFFLINE'),accountStatus:x.accountStatus});
type HospitalSummary = { name?: string; latitude?: number; longitude?: number; location?: { coordinates?: [number, number] } };
const requestOut = (x: EmergencyRequestDocument & IdDoc, hosp?: HospitalSummary | null): RequestView => {
  const coords = hosp?.location?.coordinates;
  const hospitalLatitude = hosp?.latitude ?? (Array.isArray(coords) && typeof coords[1] === 'number' ? coords[1] : undefined);
  const hospitalLongitude = hosp?.longitude ?? (Array.isArray(coords) && typeof coords[0] === 'number' ? coords[0] : undefined);
  return {
    id: String(x._id),
    requestCode: x.requestCode,
    hospitalId: String(x.hospitalId),
    hospitalName: hosp?.name,
    hospitalLatitude,
    hospitalLongitude,
    situationType: x.situationType,
    reportedAt: x.reportedAt,
    location: x.location,
    latitude: x.latitude,
    longitude: x.longitude,
    isForSomeoneElse: x.isForSomeoneElse ?? false,
    status: x.status,
    ambulanceId: x.ambulanceId ? String(x.ambulanceId) : undefined,
    providerId: x.ambulanceProviderId ? String(x.ambulanceProviderId) : undefined,
    driverId: x.driverId ? String(x.driverId) : undefined,
    etaMinutes: x.etaMinutes,
    patientName: x.patientName,
    patientPhone: x.patientPhone,
    patientAge: x.patientAge,
    severity: x.severity,
  };
};
const tripOut=(x:TripDocument&IdDoc):TripView=>({id:String(x._id),emergencyRequestId:String(x.emergencyRequestId),providerId:String(x.providerId),ambulanceId:String(x.ambulanceId),driverId:String(x.driverId),destinationHospitalId:String(x.destinationHospitalId),status:x.status,pickupOtpVerified:x.pickupOtpVerified,pickupOverrideReason:x.pickupOverrideReason,acceptedAt:x.acceptedAt,arrivedAtPickupAt:x.arrivedAtPickupAt,patientPickedUpAt:x.patientPickedUpAt,arrivedAtHospitalAt:x.arrivedAtHospitalAt,completedAt:x.completedAt,createdAt:x.createdAt,updatedAt:x.updatedAt});
async function provider(id:string){const x=await AmbulanceProviderModel.findById(oid(id,'provider')).select('-passwordHash').lean().exec();if(!x)throw new AppError('NOT_FOUND','Provider not found',404);return x;}
async function operationalProvider(id:string){const x=await AmbulanceProviderModel.findById(oid(id,'provider')).lean().exec();if(!x)throw new AppError('NOT_FOUND','Provider not found',404);active(x.accountStatus);verified(x.verificationStatus);return x;}
async function operationalDriver(id:string){const x=await AmbulanceDriverModel.findById(oid(id,'driver')).lean().exec();if(!x)throw new AppError('NOT_FOUND','Driver not found',404);active(x.accountStatus);verified(x.licenseVerificationStatus,'DRIVER_NOT_VERIFIED');return x;}
export const getProviderProfile=async(id:string)=>providerOut(await provider(id));
export const updateProviderProfile=async(id:string,input:z.infer<typeof S.providerProfileUpdateSchema>)=>{const x=await AmbulanceProviderModel.findByIdAndUpdate(oid(id,'provider'),{$set:input},{returnDocument: 'after',runValidators:true}).select('-passwordHash').lean().exec();if(!x)throw new AppError('NOT_FOUND','Provider not found',404);return providerOut(x);};
export const listAmbulances=async(pid:string,q:AmbulanceQuery)=>{await operationalProvider(pid);const p=oid(pid,'provider');const f:QueryFilter<AmbulanceDocument>={providerId:p};if(q.status)f.currentStatus=q.status;if(q.search)f.$or=[{registrationNumber:new RegExp(escape(q.search),'i')},{vehicleNumber:new RegExp(escape(q.search),'i')}];const [items,total]=await Promise.all([AmbulanceModel.find(f).sort({updatedAt:q.sortOrder==='asc'?1:-1}).skip((q.page-1)*q.limit).limit(q.limit).lean().exec(),AmbulanceModel.countDocuments(f).exec()]);const drivers=await AmbulanceDriverModel.find({providerId:p,assignedAmbulanceId:{$in:items.map(x=>x._id)}}).select('fullName phone availabilityStatus').lean().exec();const dm=new Map(drivers.map(x=>[String(x.assignedAmbulanceId),x]));return page(items.map(x=>ambulanceOut(x,dm.get(String(x._id))??null)),total,q);};
export const getAmbulance=async(pid:string,id:string)=>{await operationalProvider(pid);const p=oid(pid,'provider');const x=await AmbulanceModel.findOne({_id:oid(id,'ambulance'),providerId:p}).lean().exec();if(!x)throw new AppError('NOT_FOUND','Ambulance not found',404);const d=await AmbulanceDriverModel.findOne({providerId:p,assignedAmbulanceId:x._id}).select('fullName phone availabilityStatus').lean().exec();return ambulanceOut(x,d);};
export const createAmbulance=async(pid:string,input:z.infer<typeof S.ambulanceCreateSchema>)=>{await operationalProvider(pid);try{const x=await AmbulanceModel.create({...input,providerId:oid(pid,'provider'),verificationStatus:'PENDING',accountStatus:'PENDING',currentStatus:'OFFLINE'});return ambulanceOut(x.toObject());}catch(e:unknown){if(typeof e==='object'&&e!==null&&'code' in e&&e.code===11000)throw new AppError('DUPLICATE_AMBULANCE','Registration or vehicle number already exists',409);throw e;}};
export const updateAmbulance=async(pid:string,id:string,input:z.infer<typeof S.ambulanceUpdateSchema>)=>{await operationalProvider(pid);const x=await AmbulanceModel.findOneAndUpdate({_id:oid(id,'ambulance'),providerId:oid(pid,'provider')},{$set:input},{returnDocument: 'after',runValidators:true}).lean().exec();if(!x)throw new AppError('NOT_FOUND','Ambulance not found',404);return ambulanceOut(x);};
export const updateAmbulanceStatus=async(pid:string,id:string,status:AmbulanceStatus)=>{await operationalProvider(pid);const p=oid(pid,'provider');const a=await AmbulanceModel.findOne({_id:oid(id,'ambulance'),providerId:p}).exec();if(!a)throw new AppError('NOT_FOUND','Ambulance not found',404);const activeTrip=await TripModel.exists({ambulanceId:a._id,status:{$in:['ASSIGNED','ACCEPTED','TO_PICKUP','AT_PICKUP','PATIENT_ONBOARD','TO_HOSPITAL','AT_HOSPITAL']}});if(activeTrip&&status!=='BUSY')throw new AppError('AMBULANCE_ON_ACTIVE_TRIP','Ambulance is on an active trip',409);a.currentStatus=status;await a.save();return ambulanceOut(a.toObject());};
export const listDrivers=async(pid:string,q:DriverQuery)=>{await operationalProvider(pid);const p=oid(pid,'provider');const f:QueryFilter<AmbulanceDriverDocument>={providerId:p};if(q.status)f.availabilityStatus=q.status;if(q.search)f.$or=[{fullName:new RegExp(escape(q.search),'i')},{email:new RegExp(escape(q.search),'i')},{licenseNumber:new RegExp(escape(q.search),'i')}];const [items,total]=await Promise.all([AmbulanceDriverModel.find(f).sort({createdAt:q.sortOrder==='asc'?1:-1}).skip((q.page-1)*q.limit).limit(q.limit).lean().exec(),AmbulanceDriverModel.countDocuments(f).exec()]);return page(items.map(driverOut),total,q);};
export const getDriver=async(pid:string,id:string)=>{await operationalProvider(pid);const x=await AmbulanceDriverModel.findOne({_id:oid(id,'driver'),providerId:oid(pid,'provider')}).lean().exec();if(!x)throw new AppError('NOT_FOUND','Driver not found',404);return driverOut(x);};
export const createDriver=async(pid:string,input:z.infer<typeof S.driverCreateSchema>)=>{await operationalProvider(pid);if(await AmbulanceDriverModel.exists({$or:[{email:input.email.toLowerCase()},{licenseNumber:input.licenseNumber}]}))throw new AppError('DRIVER_ALREADY_EXISTS','Driver email or license number already exists',409);const passwordHash=await bcrypt.hash(input.password,12);const x=await AmbulanceDriverModel.create({...input,email:input.email.toLowerCase(),passwordHash,providerId:oid(pid,'provider'),licenseVerificationStatus:'PENDING',accountStatus:'PENDING',availabilityStatus:'OFFLINE'});return driverOut(x.toObject());};
export const updateDriver=async(pid:string,id:string,input:z.infer<typeof S.driverUpdateSchema>)=>{await operationalProvider(pid);const {password,...profileUpdate}=input;const update:Partial<AmbulanceDriverDocument>={...profileUpdate};if(password)update.passwordHash=await bcrypt.hash(password,12);const x=await AmbulanceDriverModel.findOneAndUpdate({_id:oid(id,'driver'),providerId:oid(pid,'provider')},{$set:update},{returnDocument: 'after',runValidators:true}).lean().exec();if(!x)throw new AppError('NOT_FOUND','Driver not found',404);return driverOut(x);};
export const assignDriver=async(pid:string,aid:string,did:string)=>{await operationalProvider(pid);const p=oid(pid,'provider'),aId=oid(aid,'ambulance'),dId=oid(did,'driver');const [a,d]=await Promise.all([AmbulanceModel.findOne({_id:aId,providerId:p}).exec(),AmbulanceDriverModel.findOne({_id:dId,providerId:p}).exec()]);if(!a)throw new AppError('NOT_FOUND','Ambulance not found',404);if(!d)throw new AppError('NOT_FOUND','Driver not found',404);const now=new Date();if((a.dispatchReservationId&&a.dispatchReservationExpiresAt&&a.dispatchReservationExpiresAt>now)||(d.dispatchReservationId&&d.dispatchReservationExpiresAt&&d.dispatchReservationExpiresAt>now))throw new AppError('DISPATCH_RESERVATION_ACTIVE','Driver or ambulance is reserved for an active dispatch offer',409);active(d.accountStatus);verified(d.licenseVerificationStatus,'DRIVER_NOT_VERIFIED');if(d.assignedAmbulanceId&&String(d.assignedAmbulanceId)!==String(aId))throw new AppError('DRIVER_ALREADY_ASSIGNED','Driver is assigned to another ambulance',409);const current=await AmbulanceDriverModel.findOne({assignedAmbulanceId:aId,_id:{$ne:dId}}).exec();if(current)throw new AppError('AMBULANCE_ALREADY_ASSIGNED','Ambulance already has a driver',409);d.assignedAmbulanceId=aId;await d.save();return driverOut(d.toObject());};
export const unassignDriver=async(pid:string,aid:string)=>{await operationalProvider(pid);const p=oid(pid,'provider');const a=await AmbulanceModel.findOne({_id:oid(aid,'ambulance'),providerId:p}).exec();if(!a)throw new AppError('NOT_FOUND','Ambulance not found',404);const d=await AmbulanceDriverModel.findOne({assignedAmbulanceId:a._id,providerId:p}).exec();if(!d)return {unassigned:true};const now=new Date();if((a.dispatchReservationId&&a.dispatchReservationExpiresAt&&a.dispatchReservationExpiresAt>now)||(d.dispatchReservationId&&d.dispatchReservationExpiresAt&&d.dispatchReservationExpiresAt>now))throw new AppError('DISPATCH_RESERVATION_ACTIVE','Driver or ambulance is reserved for an active dispatch offer',409);d.assignedAmbulanceId=undefined;d.availabilityStatus='OFFLINE';await d.save();return {unassigned:true};};
const requestFilter=(pid:string,q:RequestQuery)=>{const p=oid(pid,'provider');const f:QueryFilter<EmergencyRequestDocument>={status:'AMBULANCE_COORDINATION',$or:[{ambulanceProviderId:p},{ambulanceProviderId:{$exists:false}}]};if(q.ambulance)f.ambulanceId=oid(q.ambulance,'ambulance');if(q.driver)f.driverId=oid(q.driver,'driver');if(q.status&&q.status!=='AMBULANCE_COORDINATION')f.status=q.status;if(q.search)f.$and=[{$or:[{requestCode:new RegExp(escape(q.search),'i')},{situationType:new RegExp(escape(q.search),'i')}]}];if(q.from||q.to)f.reportedAt={...(q.from?{$gte:q.from}:{}),...(q.to?{$lte:q.to}:{})};return f;};
export const listProviderRequests = async (pid: string, q: RequestQuery) => {
  await operationalProvider(pid);
  const f = requestFilter(pid, q);
  const [items, total] = await Promise.all([
    EmergencyRequestModel.find(f).sort({ reportedAt: q.sortOrder === 'asc' ? 1 : -1 }).skip((q.page - 1) * q.limit).limit(q.limit).lean().exec(),
    EmergencyRequestModel.countDocuments(f).exec()
  ]);
  const hospitalIds = [...new Set(items.map((i) => i.hospitalId))];
  const hospitals = await HospitalModel.find({ _id: { $in: hospitalIds } }).select('name latitude longitude location').lean().exec();
  const hm = new Map(hospitals.map((h) => [String(h._id), h]));
  return page(items.map((i) => requestOut(i, hm.get(String(i.hospitalId)))), total, q);
};
export const getProviderRequest = async (pid: string, id: string) => {
  await operationalProvider(pid);
  const p = oid(pid, 'provider');
  const x = await EmergencyRequestModel.findOne({ _id: oid(id, 'request'), status: 'AMBULANCE_COORDINATION', $or: [{ ambulanceProviderId: p }, { ambulanceProviderId: { $exists: false } }] }).lean().exec();
  if (!x) throw new AppError('NOT_FOUND', 'Request not found', 404);
  const hosp = await HospitalModel.findById(x.hospitalId).select('name latitude longitude location').lean().exec();
  return requestOut(x, hosp);
};
export const assignRequest = async (pid: string, rid: string, aid: string) => {
  await operationalProvider(pid);
  if (await DispatchJobModel.exists({ emergencyRequestId: oid(rid, 'request') })) throw new AppError('DISPATCH_ENGINE_MANAGED', 'This request is controlled by the automatic dispatch engine. Use dispatch job operations instead of legacy direct assignment.', 409);
  const p = oid(pid, 'provider'), aId = oid(aid, 'ambulance');
  const a = await AmbulanceModel.findOne({ _id: aId, providerId: p, currentStatus: 'AVAILABLE', verificationStatus: 'VERIFIED', accountStatus: 'ACTIVE', $or: [{ dispatchReservationId: { $exists: false } }, { dispatchReservationId: null }, { dispatchReservationExpiresAt: { $lte: new Date() } }] }).exec();
  if (!a) throw new AppError('AMBULANCE_UNAVAILABLE', 'Ambulance is unavailable or not verified', 409);
  const x = await EmergencyRequestModel.findOneAndUpdate({ _id: oid(rid, 'request'), status: 'AMBULANCE_COORDINATION', ambulanceId: { $exists: false }, $or: [{ ambulanceProviderId: { $exists: false } }, { ambulanceProviderId: p }] }, { $set: { ambulanceProviderId: p, ambulanceId: aId } }, { returnDocument: 'after' }).lean().exec();
  if (!x) throw new AppError('REQUEST_ALREADY_ASSIGNED', 'Request is already assigned', 409);
  a.currentStatus = 'BUSY';
  await a.save();
  const hosp = await HospitalModel.findById(x.hospitalId).select('name latitude longitude location').lean().exec();
  return requestOut(x, hosp);
};
export const listDriverRequests = async (did: string, q: RequestQuery) => {
  const d = await operationalDriver(did);
  const f: QueryFilter<EmergencyRequestDocument> = { status: 'AMBULANCE_COORDINATION', $or: [{ driverId: d._id }, { ambulanceId: d.assignedAmbulanceId, driverId: { $exists: false } }] };
  if (q.ambulance) f.ambulanceId = oid(q.ambulance, 'ambulance');
  if (q.search) f.$or = [{ requestCode: new RegExp(escape(q.search), 'i') }, { situationType: new RegExp(escape(q.search), 'i') }];
  const [items, total] = await Promise.all([
    EmergencyRequestModel.find(f).sort({ reportedAt: q.sortOrder === 'asc' ? 1 : -1 }).skip((q.page - 1) * q.limit).limit(q.limit).lean().exec(),
    EmergencyRequestModel.countDocuments(f).exec()
  ]);
  const hospitalIds = [...new Set(items.map((i) => i.hospitalId))];
  const hospitals = await HospitalModel.find({ _id: { $in: hospitalIds } }).select('name latitude longitude location').lean().exec();
  const hm = new Map(hospitals.map((h) => [String(h._id), h]));
  return page(items.map((i) => requestOut(i, hm.get(String(i.hospitalId)))), total, q);
};
export const getDriverRequest = async (did: string, id: string) => {
  const d = await operationalDriver(did);
  const x = await EmergencyRequestModel.findOne({ _id: oid(id, 'request'), status: 'AMBULANCE_COORDINATION', $or: [{ driverId: d._id }, { ambulanceId: d.assignedAmbulanceId, driverId: { $exists: false } }] }).lean().exec();
  if (!x) throw new AppError('NOT_FOUND', 'Request not found', 404);
  const hosp = await HospitalModel.findById(x.hospitalId).select('name latitude longitude location').lean().exec();
  return requestOut(x, hosp);
};
export const acceptRequest = async (did: string, id: string) => {
  const d = await operationalDriver(did);
  if (await DispatchJobModel.exists({ emergencyRequestId: oid(id, 'request') })) throw new AppError('DISPATCH_OFFER_REQUIRED', 'This request must be accepted through its authenticated, unexpired dispatch offer.', 409);
  if (d.dispatchReservationId && d.dispatchReservationExpiresAt && d.dispatchReservationExpiresAt > new Date()) throw new AppError('DISPATCH_RESERVATION_ACTIVE', 'Driver is reserved for an active dispatch offer.', 409);
  if (d.availabilityStatus === 'OFFLINE' || !d.assignedAmbulanceId) throw new AppError('DRIVER_UNAVAILABLE', 'Driver is offline or has no assigned ambulance', 409);
  const a = await AmbulanceModel.findOne({ _id: d.assignedAmbulanceId, providerId: d.providerId, currentStatus: 'BUSY', verificationStatus: 'VERIFIED', accountStatus: 'ACTIVE' }).exec();
  if (!a) throw new AppError('AMBULANCE_UNAVAILABLE', 'Assigned ambulance is not operational', 409);
  const x = await EmergencyRequestModel.findOneAndUpdate({ _id: oid(id, 'request'), status: 'AMBULANCE_COORDINATION', ambulanceId: a._id, driverId: { $exists: false } }, { $set: { driverId: d._id } }, { returnDocument: 'after' }).lean().exec();
  if (!x) throw new AppError('REQUEST_ALREADY_ASSIGNED', 'Request is already accepted', 409);
  const existing = await TripModel.findOne({ emergencyRequestId: x._id, status: { $in: activeTripStatuses } }).sort({ createdAt: -1 }).exec();
  if (existing) {
    try { await recordHospitalCoordinationEvent({ emergencyId: String(x._id), tripId: String(existing._id), type: 'AMBULANCE_ASSIGNED' }); }
    catch (error) { console.error('Hospital assignment notification will reconcile from persisted trip:', error instanceof Error ? error.message : 'notification persistence failed'); }
    return tripOut(existing.toObject());
  }
  const acceptedAt = new Date();
  const trip = await TripModel.create({ emergencyRequestId: x._id, providerId: d.providerId, ambulanceId: a._id, driverId: d._id, destinationHospitalId: x.hospitalId, status: 'ACCEPTED', acceptedAt, statusHistory: [{ status: 'ACCEPTED', changedAt: acceptedAt, actorId: d._id, actorRole: 'AMBULANCE_DRIVER' }] });
  await AmbulanceDriverModel.updateOne({ _id: d._id }, { $set: { availabilityStatus: 'BUSY' } }).exec();
  const out = tripOut(trip.toObject());
  try { await recordHospitalCoordinationEvent({ emergencyId: String(x._id), tripId: String(trip._id), type: 'AMBULANCE_ASSIGNED' }); }
  catch (error) { console.error('Hospital assignment notification will reconcile from persisted trip:', error instanceof Error ? error.message : 'notification persistence failed'); }
  broadcastEvent(`emergency:${x._id}`, 'dispatch:accepted', out);
  broadcastEvent(`hospital:${x.hospitalId}`, 'hospital:incoming-patient', out);
  broadcastEvent('operations', 'dispatch:accepted', out);
  return out;
};
export const rejectRequest = async (did: string, id: string) => {
  const d = await operationalDriver(did);
  if (await DispatchJobModel.exists({ emergencyRequestId: oid(id, 'request') })) throw new AppError('DISPATCH_OFFER_REQUIRED', 'This request must be rejected through its authenticated dispatch offer.', 409);
  const x = await EmergencyRequestModel.findOneAndUpdate({ _id: oid(id, 'request'), status: 'AMBULANCE_COORDINATION', driverId: { $exists: false }, ambulanceId: d.assignedAmbulanceId }, { $unset: { ambulanceId: 1, ambulanceProviderId: 1 } }, { returnDocument: 'after' }).lean().exec();
  if (!x) throw new AppError('REQUEST_ALREADY_ASSIGNED', 'Request is no longer available', 409);
  const a = d.assignedAmbulanceId ? await AmbulanceModel.findOne({ _id: d.assignedAmbulanceId, providerId: d.providerId }).exec() : null;
  if (a) { a.currentStatus = 'AVAILABLE'; await a.save(); }
  const hosp = await HospitalModel.findById(x.hospitalId).select('name latitude longitude location').lean().exec();
  const out = requestOut(x, hosp);
  broadcastEvent(`emergency:${x._id}`, 'dispatch:declined', out);
  return out;
};
const activeTripStatuses: TripStatus[] = [
  'DISPATCH_OFFERED',
  'ASSIGNED',
  'ACCEPTED',
  'TO_PICKUP',
  'AT_PICKUP',
  'PICKUP_VERIFICATION',
  'PATIENT_ONBOARD',
  'TO_HOSPITAL',
  'AT_HOSPITAL',
  'HANDOVER_PENDING',
  'HANDOVER_CONFIRMED',
];
export const allowedTripTransitions: { [K in TripStatus]?: TripStatus[] } = {
  DISPATCH_OFFERED: ['ACCEPTED', 'OFFER_EXPIRED', 'OFFER_REJECTED', 'CANCELLED'],
  ASSIGNED: ['ACCEPTED', 'TO_PICKUP', 'CANCELLED', 'REASSIGNED'],
  ACCEPTED: ['TO_PICKUP', 'AT_PICKUP', 'AMBULANCE_BREAKDOWN', 'BACKUP_REQUIRED', 'CANCELLED', 'REASSIGNED'],
  TO_PICKUP: ['AT_PICKUP', 'AMBULANCE_BREAKDOWN', 'BACKUP_REQUIRED', 'CANCELLED', 'REASSIGNED'],
  AT_PICKUP: ['PICKUP_VERIFICATION', 'PATIENT_ONBOARD', 'PATIENT_NOT_FOUND', 'TRANSPORT_REFUSED', 'AMBULANCE_BREAKDOWN', 'CANCELLED'],
  PICKUP_VERIFICATION: ['PATIENT_ONBOARD', 'PATIENT_NOT_FOUND', 'TRANSPORT_REFUSED', 'CANCELLED'],
  PATIENT_ONBOARD: ['TO_HOSPITAL', 'AT_HOSPITAL', 'HOSPITAL_DIVERSION', 'AMBULANCE_BREAKDOWN', 'BACKUP_REQUIRED'],
  TO_HOSPITAL: ['AT_HOSPITAL', 'HOSPITAL_DIVERSION', 'AMBULANCE_BREAKDOWN', 'BACKUP_REQUIRED'],
  AT_HOSPITAL: ['HANDOVER_PENDING', 'HANDOVER_CONFIRMED', 'COMPLETED', 'HOSPITAL_DIVERSION'],
  HANDOVER_PENDING: ['HANDOVER_CONFIRMED', 'COMPLETED'],
  HANDOVER_CONFIRMED: ['COMPLETED'],
  COMPLETED: [],
  OFFER_EXPIRED: [],
  OFFER_REJECTED: [],
  PATIENT_NOT_FOUND: [],
  TRANSPORT_REFUSED: [],
  AMBULANCE_BREAKDOWN: ['REASSIGNED'],
  HOSPITAL_DIVERSION: ['TO_HOSPITAL', 'AT_HOSPITAL'],
  BACKUP_REQUIRED: ['REASSIGNED'],
  CANCELLED: [],
  REASSIGNED: [],
};
const transition = allowedTripTransitions;
async function driverTrip(id:string,did:string){const x=await TripModel.findOne({_id:oid(id,'trip'),driverId:oid(did,'driver')}).lean().exec();if(!x)throw new AppError('NOT_FOUND','Trip not found',404);return x;}
async function moveTrip(
  did: string,
  id: string,
  next: TripStatus,
  options?: { reason?: string; postTripTurnover?: boolean; idempotencyKey?: string },
) {
  const current = await driverTrip(id, did);
  if (options?.idempotencyKey && current.idempotencyKeys?.includes(options.idempotencyKey)) {
    return tripOut(current);
  }
  if (!transition[current.status]?.includes(next)) {
    throw new AppError('INVALID_TRIP_TRANSITION', 'Trip transition is not allowed', 409);
  }
  const set: Partial<TripDocument> = { status: next };
  const now = new Date();
  if (next === 'AT_PICKUP') set.arrivedAtPickupAt = now;
  if (next === 'PATIENT_ONBOARD') set.patientPickedUpAt = now;
  if (next === 'AT_HOSPITAL') set.arrivedAtHospitalAt = now;
  if (next === 'HANDOVER_PENDING') set.handoverPendingAt = now;
  if (next === 'HANDOVER_CONFIRMED') set.handoverConfirmedAt = now;
  if (next === 'COMPLETED') set.completedAt = now;
  const updateOps: Record<string, unknown> = {
    $set: set,
    $push: {
      statusHistory: {
        status: next,
        changedAt: now,
        actorId: oid(did, 'driver'),
        actorRole: 'AMBULANCE_DRIVER',
        previousStatus: current.status,
        ...(options?.reason ? { reason: options.reason } : {}),
      },
    },
  };
  if (options?.idempotencyKey) {
    (updateOps.$push as Record<string, unknown>).idempotencyKeys = options.idempotencyKey;
  }
  const x = await TripModel.findOneAndUpdate(
    { _id: current._id, driverId: oid(did, 'driver'), status: current.status },
    updateOps,
    { returnDocument: 'after' },
  ).lean().exec();
  if (!x) throw new AppError('INVALID_TRIP_TRANSITION', 'Trip changed before this action could be applied', 409);

  if (next === 'AT_HOSPITAL' || next === 'HANDOVER_PENDING') {
    await HospitalPatientModel.updateOne(
      { emergencyId: x.emergencyRequestId, hospitalId: x.destinationHospitalId, coordinationStatus: { $nin: ['RESOLVED', 'CANCELLED'] } },
      { $set: { coordinationStatus: 'AT_HOSPITAL' } },
    ).exec();
  }
  if (next === 'COMPLETED') {
    const nextAmbulanceStatus: AmbulanceStatus = options?.postTripTurnover ? 'CLEANING' : 'AVAILABLE';
    await Promise.all([
      AmbulanceModel.updateOne(
        { _id: x.ambulanceId, currentStatus: { $in: ['BUSY', 'ASSIGNED', 'AVAILABLE'] } },
        { $set: { currentStatus: nextAmbulanceStatus } },
      ).exec(),
      AmbulanceDriverModel.updateOne({ _id: x.driverId, availabilityStatus: 'BUSY' }, { $set: { availabilityStatus: 'ONLINE', isOnDuty: true } }).exec(),
      EmergencyRequestModel.updateOne(
        { _id: x.emergencyRequestId, status: 'AMBULANCE_COORDINATION' },
        { $set: { status: 'RESOLVED' }, $push: { statusHistory: { status: 'RESOLVED', changedAt: now, previousStatus: 'AMBULANCE_COORDINATION', actorId: x.driverId, actorRole: 'AMBULANCE_DRIVER' } } },
      ).exec(),
      HospitalPatientModel.updateOne(
        { emergencyId: x.emergencyRequestId, hospitalId: x.destinationHospitalId, coordinationStatus: { $nin: ['RESOLVED', 'CANCELLED'] } },
        { $set: { coordinationStatus: 'RESOLVED' } },
      ).exec(),
    ]);
  }
  if(next==='CANCELLED'){
    await Promise.all([
      AmbulanceModel.updateOne({_id:x.ambulanceId,currentStatus:'BUSY'},{$set:{currentStatus:'AVAILABLE'}}).exec(),
      AmbulanceDriverModel.updateOne({_id:x.driverId,availabilityStatus:'BUSY'},{$set:{availabilityStatus:'ONLINE',isOnDuty:true}}).exec(),
      EmergencyRequestModel.updateOne(
        {_id:x.emergencyRequestId,status:'AMBULANCE_COORDINATION',ambulanceId:x.ambulanceId},
        {$unset:{ambulanceId:1,ambulanceProviderId:1,driverId:1,etaMinutes:1}}
      ).exec(),
      HospitalPatientModel.updateOne(
        {emergencyId:x.emergencyRequestId,hospitalId:x.destinationHospitalId,coordinationStatus:{$nin:['RESOLVED','CANCELLED']}},
        {$set:{coordinationStatus:'REASSIGNMENT_REQUIRED'},$unset:{ambulanceId:1,etaMinutes:1}}
      ).exec(),
    ]);
    const job=await DispatchJobModel.findOne({emergencyRequestId:x.emergencyRequestId,status:'ACCEPTED',acceptedTripId:x._id}).lean().exec();
    if(job){
      const set:Record<string,unknown>={status:'PENDING',generation:job.generation+1,nextAttemptAt:now};
      const options:Record<string,unknown>={};
      if(job.currentAttemptId){
        set['attempts.$[attempt].status']='CANCELLED';
        set['attempts.$[attempt].respondedAt']=now;
        set['attempts.$[attempt].reason']='Trip cancelled before transport; returning emergency to dispatch.';
        options.arrayFilters=[{'attempt.attemptId':job.currentAttemptId}];
      }
      await DispatchJobModel.updateOne({_id:job._id,status:'ACCEPTED',acceptedTripId:x._id},{
        $set:set,
        $unset:{acceptedTripId:1,currentAttemptId:1,currentProviderId:1,currentAmbulanceId:1,currentDriverId:1,deadlineAt:1,leaseUntil:1,leaseToken:1,exhaustedAt:1,escalatedAt:1,escalationReason:1},
        $push:{events:{event:'TRIP_CANCELLED_REDISPATCH_QUEUED',at:now,actorId:oid(did,'driver'),actorRole:'AMBULANCE_DRIVER',reason:'Trip cancelled before patient transport.'}},
      },options).exec();
    }
  }
  const eventType=hospitalNotificationTypeForTripStatus(next);
  if(eventType){
    try{await recordHospitalCoordinationEvent({emergencyId:String(x.emergencyRequestId),tripId:String(x._id),type:eventType});}
    catch(error){console.error('Hospital trip notification will reconcile from persisted trip history:',error instanceof Error?error.message:'notification persistence failed');}
  }
  const out = tripOut(x);
  broadcastEvent(`emergency:${x.emergencyRequestId}`, 'tracking:status', out);
  broadcastEvent(`emergency:${x.emergencyRequestId}`, 'trip:updated', out);
  broadcastEvent(`trip:${x._id}`, 'tracking:status', out);
  broadcastEvent(`trip:${x._id}`, 'trip:updated', out);
  broadcastEvent(`hospital:${x.destinationHospitalId}`, 'hospital:incoming-patient', out);
  broadcastEvent(`driver:${x.driverId}`, 'trip:updated', out);
  broadcastEvent('admin:fleet', 'trip:updated', out);
  broadcastEvent('operations', 'tracking:status', out);
  return out;
};
export const listDriverTrips=async(did:string,q:TripQuery)=>{await operationalDriver(did);const f:QueryFilter<TripDocument>={driverId:oid(did,'driver')};if(q.status)f.status=q.status;if(q.ambulance)f.ambulanceId=oid(q.ambulance,'ambulance');if(q.from||q.to)f.createdAt={...(q.from?{$gte:q.from}:{}),...(q.to?{$lte:q.to}:{})};const [items,total]=await Promise.all([TripModel.find(f).sort({createdAt:q.sortOrder==='asc'?1:-1}).skip((q.page-1)*q.limit).limit(q.limit).lean().exec(),TripModel.countDocuments(f).exec()]);return page(items.map(tripOut),total,q);};
export const getDriverTrip=async(did:string,id:string)=>{
  const trip=await driverTrip(id,did);
  const emergency=await EmergencyRequestModel.findById(trip.emergencyRequestId).lean().exec();
  if(!emergency)throw new AppError('NOT_FOUND','Trip request not found',404);
  const [hospital,ambulance]=await Promise.all([
    HospitalModel.findById(emergency.hospitalId).select('name latitude longitude location').lean().exec(),
    AmbulanceModel.findById(trip.ambulanceId).select('vehicleNumber registrationNumber ambulanceType').lean().exec(),
  ]);
  return {
    ...tripOut(trip),
    request:requestOut(emergency,hospital),
    ambulance:ambulance?{
      id:String(ambulance._id),
      vehicleNumber:ambulance.vehicleNumber,
      registrationNumber:ambulance.registrationNumber,
      ambulanceType:ambulance.ambulanceType,
    }:null,
  };
};
export const arrivedPickup=async(did:string,id:string)=>moveTrip(did,id,'AT_PICKUP');
export const patientPickedUp = async (did: string, id: string, payload?: { otp?: string; overrideReason?: string }) => {
  const current = await driverTrip(id, did);
  if (current.status === 'TO_HOSPITAL') return tripOut(current);
  if (!['AT_PICKUP', 'PICKUP_VERIFICATION', 'PATIENT_ONBOARD'].includes(current.status)) {
    throw new AppError('INVALID_TRIP_TRANSITION', `Cannot verify pickup while trip is in ${current.status}.`, 409);
  }

  const expectedOtp = current.pickupOtp;
  const providedOtp = typeof payload?.otp === 'string' ? payload.otp.trim() : undefined;
  const overrideReason = typeof payload?.overrideReason === 'string' ? payload.overrideReason.trim() : undefined;

  let reason: string | undefined = undefined;

  if (providedOtp) {
    if (current.pickupOtpExpiresAt && current.pickupOtpExpiresAt.getTime() <= Date.now()) {
      throw new AppError('PICKUP_OTP_EXPIRED', 'The pickup OTP has expired. Use an authorized emergency override with a reason.', 400);
    }
    if ((current.pickupOtpAttempts ?? 0) >= 5) {
      throw new AppError('PICKUP_OTP_LOCKED', 'Maximum OTP attempts exceeded. Use an authorized emergency override with a reason.', 429);
    }
    if (expectedOtp && providedOtp !== expectedOtp) {
      await TripModel.updateOne({ _id: current._id }, { $inc: { pickupOtpAttempts: 1 } }).exec();
      throw new AppError('INVALID_PICKUP_OTP', 'The provided 6-digit pickup verification code is incorrect.', 400);
    }
  } else if (overrideReason) {
    if (overrideReason.length < 4) {
      throw new AppError('INVALID_OVERRIDE_REASON', 'Emergency override reason must be at least 4 characters.', 400);
    }
    reason = overrideReason;
    broadcastEvent('admin:fleet', 'trip:otp-override', {
      tripId: String(current._id),
      emergencyRequestId: String(current.emergencyRequestId),
      driverId: did,
      reason: overrideReason,
      timestamp: new Date().toISOString(),
    });
  } else {
    if (!current.pickupOtpVerified && expectedOtp) {
      throw new AppError('PICKUP_VERIFICATION_REQUIRED', 'Patient pickup OTP or an authorized emergency override reason is required.', 400);
    }
  }

  const updateFields: Partial<TripDocument> = {
    pickupOtpVerified: true,
  };
  if (reason) {
    updateFields.pickupOverrideReason = reason;
  }

  await Promise.all([
    TripModel.updateOne({ _id: current._id }, { $set: updateFields }).exec(),
    EmergencyRequestModel.updateOne(
      { _id: current.emergencyRequestId },
      { $set: { pickupOtpVerified: true, ...(reason ? { pickupOverrideReason: reason } : {}) } }
    ).exec(),
  ]);

  if (current.status === 'PATIENT_ONBOARD') return moveTrip(did, id, 'TO_HOSPITAL');
  await moveTrip(did, id, 'PATIENT_ONBOARD');
  return moveTrip(did, id, 'TO_HOSPITAL');
};
export const arrivedHospital = async (did: string, id: string) => moveTrip(did, id, 'AT_HOSPITAL');
export const completeTrip = async (did: string, id: string, opts?: { postTripTurnover?: boolean; idempotencyKey?: string }) =>
  moveTrip(did, id, 'COMPLETED', opts);
export const cancelTrip = async (did: string, id: string) => moveTrip(did, id, 'CANCELLED');
export const handleTripException = async (
  did: string,
  id: string,
  input: {
    outcome: 'PATIENT_NOT_FOUND' | 'TRANSPORT_REFUSED' | 'AMBULANCE_BREAKDOWN' | 'HOSPITAL_DIVERSION' | 'BACKUP_REQUIRED' | 'CANCELLED';
    reason: string;
    diversionHospitalId?: string;
    idempotencyKey?: string;
  },
) => {
  const current = await driverTrip(id, did);
  if (input.idempotencyKey && current.idempotencyKeys?.includes(input.idempotencyKey)) {
    return tripOut(current);
  }
  const now = new Date();
  if (input.outcome === 'HOSPITAL_DIVERSION') {
    if (!input.diversionHospitalId) {
      throw new AppError('DIVERSION_HOSPITAL_REQUIRED', 'Target diversion hospital is required.', 400);
    }
    const targetHospital = await HospitalModel.findOne({
      _id: oid(input.diversionHospitalId, 'hospital'),
      accountStatus: 'ACTIVE',
      verificationStatus: 'VERIFIED',
    }).lean().exec();
    if (!targetHospital) {
      throw new AppError('HOSPITAL_NOT_ELIGIBLE', 'Selected diversion hospital is not active and verified.', 409);
    }
    const updated = await TripModel.findOneAndUpdate(
      { _id: current._id, driverId: oid(did, 'driver') },
      {
        $set: {
          divertedFromHospitalId: current.destinationHospitalId,
          destinationHospitalId: targetHospital._id,
          status: 'TO_HOSPITAL',
        },
        $push: {
          statusHistory: {
            status: 'HOSPITAL_DIVERSION',
            changedAt: now,
            actorId: oid(did, 'driver'),
            actorRole: 'AMBULANCE_DRIVER',
            previousStatus: current.status,
            reason: input.reason,
          },
          ...(input.idempotencyKey ? { idempotencyKeys: input.idempotencyKey } : {}),
        },
      },
      { returnDocument: 'after' },
    ).lean().exec();
    if (!updated) throw new AppError('NOT_FOUND', 'Trip not found', 404);
    await EmergencyRequestModel.updateOne(
      { _id: updated.emergencyRequestId },
      { $set: { hospitalId: targetHospital._id } },
    ).exec();
    const out = tripOut(updated);
    broadcastEvent(`trip:${updated._id}`, 'trip:updated', out);
    broadcastEvent(`emergency:${updated.emergencyRequestId}`, 'trip:updated', out);
    broadcastEvent(`hospital:${targetHospital._id}`, 'hospital:incoming-patient', out);
    broadcastEvent('admin:fleet', 'trip:updated', out);
    return out;
  }

  const out = await moveTrip(did, id, input.outcome, { reason: input.reason, idempotencyKey: input.idempotencyKey });
  if (['AMBULANCE_BREAKDOWN', 'BACKUP_REQUIRED'].includes(input.outcome)) {
    await Promise.all([
      AmbulanceModel.updateOne(
        { _id: current.ambulanceId },
        { $set: { currentStatus: input.outcome === 'AMBULANCE_BREAKDOWN' ? 'MAINTENANCE' : 'AVAILABLE' } },
      ).exec(),
      AmbulanceDriverModel.updateOne(
        { _id: current.driverId },
        { $set: { availabilityStatus: input.outcome === 'AMBULANCE_BREAKDOWN' ? 'UNAVAILABLE' : 'ONLINE' } },
      ).exec(),
      EmergencyRequestModel.updateOne(
        { _id: current.emergencyRequestId, status: 'AMBULANCE_COORDINATION' },
        { $unset: { ambulanceId: 1, ambulanceProviderId: 1, driverId: 1, etaMinutes: 1 } },
      ).exec(),
    ]);
    const job = await DispatchJobModel.findOne({ emergencyRequestId: current.emergencyRequestId }).lean().exec();
    if (job) {
      await DispatchJobModel.updateOne(
        { _id: job._id },
        {
          $set: { status: 'PENDING', generation: job.generation + 1, nextAttemptAt: now },
          $unset: { acceptedTripId: 1, currentAttemptId: 1, currentProviderId: 1, currentAmbulanceId: 1, currentDriverId: 1, deadlineAt: 1 },
          $push: {
            events: {
              event: `TRIP_${input.outcome}_REDISPATCH_QUEUED`,
              at: now,
              actorId: oid(did, 'driver'),
              actorRole: 'AMBULANCE_DRIVER',
              reason: input.reason,
            },
          },
        },
      ).exec();
    }
  } else if (['PATIENT_NOT_FOUND', 'TRANSPORT_REFUSED'].includes(input.outcome)) {
    await Promise.all([
      AmbulanceModel.updateOne({ _id: current.ambulanceId, currentStatus: 'BUSY' }, { $set: { currentStatus: 'AVAILABLE' } }).exec(),
      AmbulanceDriverModel.updateOne({ _id: current.driverId, availabilityStatus: 'BUSY' }, { $set: { availabilityStatus: 'ONLINE', isOnDuty: true } }).exec(),
      EmergencyRequestModel.updateOne(
        { _id: current.emergencyRequestId, status: 'AMBULANCE_COORDINATION' },
        { $set: { status: 'CANCELLED' } },
      ).exec(),
    ]);
  }
  return out;
};
export const listProviderTrips=async(pid:string,q:TripQuery)=>{await operationalProvider(pid);const f:QueryFilter<TripDocument>={providerId:oid(pid,'provider')};if(q.status)f.status=q.status;if(q.ambulance)f.ambulanceId=oid(q.ambulance,'ambulance');if(q.driver)f.driverId=oid(q.driver,'driver');if(q.from||q.to)f.createdAt={...(q.from?{$gte:q.from}:{}),...(q.to?{$lte:q.to}:{})};const [items,total]=await Promise.all([TripModel.find(f).sort({createdAt:q.sortOrder==='asc'?1:-1}).skip((q.page-1)*q.limit).limit(q.limit).lean().exec(),TripModel.countDocuments(f).exec()]);return page(items.map(tripOut),total,q);};
export const getProviderTrip=async(pid:string,id:string)=>{await operationalProvider(pid);const x=await TripModel.findOne({_id:oid(id,'trip'),providerId:oid(pid,'provider')}).lean().exec();if(!x)throw new AppError('NOT_FOUND','Trip not found',404);return tripOut(x);};
export const getDriverProfile=async(id:string)=>driverOut(await operationalDriver(id));
export const updateDriverProfile=async(id:string,input:z.infer<typeof S.driverUpdateSchema>)=>{const d=await operationalDriver(id);const {password: _password,...profileUpdate}=input;void _password;const update:Partial<AmbulanceDriverDocument>={...profileUpdate};const x=await AmbulanceDriverModel.findByIdAndUpdate(d._id,{$set:update},{returnDocument: 'after',runValidators:true}).lean().exec();if(!x)throw new AppError('NOT_FOUND','Driver not found',404);return driverOut(x);};
export const updateDriverLocation=async(did:string,input:z.infer<typeof S.ambulanceLocationUpdateSchema>)=>{
  const d=await operationalDriver(did);
  if(!d.assignedAmbulanceId) throw new AppError('DRIVER_AMBULANCE_NOT_ASSIGNED','Driver has no assigned ambulance',409);
  if(d.availabilityStatus==='OFFLINE') throw new AppError('DRIVER_OFFLINE','Location updates are allowed only while the driver is on duty',409);
  const a=await AmbulanceModel.findOneAndUpdate(
    {_id:d.assignedAmbulanceId,...(d.providerId ? {providerId:d.providerId} : {}),verificationStatus:'VERIFIED',accountStatus:'ACTIVE'},
    {$set:{currentLatitude:input.latitude,currentLongitude:input.longitude,location:{type:'Point',coordinates:[input.longitude,input.latitude]},locationUpdatedAt:new Date()}},
    {returnDocument: 'after'}
  ).lean().exec();
  if(!a) throw new AppError('AMBULANCE_UNAVAILABLE','Assigned ambulance is not operational',409);
  const updatedAtIso = a.updatedAt ? new Date(a.updatedAt).toISOString() : new Date().toISOString();
  const telemetry = {
    ambulanceId:String(a._id),
    driverId:did,
    latitude:a.currentLatitude,
    longitude:a.currentLongitude,
    accuracy:input.accuracy,
    accuracyMeters:input.accuracy,
    locationUpdatedAt:a.locationUpdatedAt,
    updatedAt:updatedAtIso,
    freshness:'FRESH' as const
  };
  broadcastEvent('operations', 'tracking:location:update', telemetry);
  broadcastEvent(`driver:${did}`, 'tracking:location:update', telemetry);

  // Fan out only to the active trip's authorized emergency and destination
  // hospital channels. The realtime route independently checks channel access.
  const activeTrip = await TripModel.findOne({
    driverId: d._id,
    status: { $in: ['ASSIGNED', 'ACCEPTED', 'TO_PICKUP', 'AT_PICKUP', 'PATIENT_ONBOARD', 'TO_HOSPITAL', 'AT_HOSPITAL'] },
  }).select('emergencyRequestId destinationHospitalId status').lean().exec();
  if (activeTrip) {
    const tripTelemetry = {
      ...telemetry,
      emergencyRequestId: String(activeTrip.emergencyRequestId),
      destinationHospitalId: String(activeTrip.destinationHospitalId),
      tripStatus: activeTrip.status,
    };
    broadcastEvent(`emergency:${activeTrip.emergencyRequestId}`, 'tracking:location:update', tripTelemetry);
    broadcastEvent(`hospital:${activeTrip.destinationHospitalId}`, 'tracking:location:update', tripTelemetry);
  }
  return telemetry;
};
export const getDriverStatus=async(id:string)=>{const d=await AmbulanceDriverModel.findById(oid(id,'driver')).lean().exec();if(!d)throw new AppError('NOT_FOUND','Driver not found',404);return {status:d.availabilityStatus,updatedAt:d.updatedAt};};
export const updateDriverStatus=async(id:string,status:DriverAvailabilityStatus)=>{const d=await operationalDriver(id);const activeTrip=await TripModel.exists({driverId:d._id,status:{$in:activeTripStatuses}});if(status==='BUSY'&&!activeTrip)throw new AppError('INVALID_DRIVER_STATUS','Driver cannot be BUSY without an active trip',409);if(status==='OFFLINE'&&activeTrip)throw new AppError('DRIVER_ON_ACTIVE_TRIP','Driver cannot go offline during an active trip',409);const x=await AmbulanceDriverModel.findByIdAndUpdate(d._id,{$set:{availabilityStatus:status}},{returnDocument: 'after'}).lean().exec();return {status:x!.availabilityStatus,updatedAt:x!.updatedAt};};
