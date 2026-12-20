import express from "express"

import {
    getSingleDoctor,
    getAllDoctor,
    updateDoctor,
    deleteDoctor,
    getDoctorsByService,
    getDoctorProfile,getUserAppointments,getServiceNames
} from '../../controllers/doctorController/doctorController.js'
import { authenticate, restrict, restrictToSelf } from "../../auth/verifyToken.js"
import reviewRoute from '../reviewRoutes/reviewRouter.js'
import { get } from "mongoose";
const router = express.Router();
//nested route

router.use("/:doctorId/reviews", reviewRoute);

router.get('/:id',getSingleDoctor)
router.get('/',getAllDoctor)
router.put('/:id',authenticate, restrict(["doctor"]),updateDoctor)
router.delete('/:id',authenticate, restrict(["doctor"]), restrictToSelf("id"),deleteDoctor)
router.get('/services', getServiceNames);
router.get('/profile/me', authenticate, restrict(['doctor']),getDoctorProfile)
router.get('/my-appointments/:doctorId', authenticate,restrict(['doctor']), restrictToSelf("doctorId"), getUserAppointments);
router.get('/services/:serviceId',getDoctorsByService);


export default  router;