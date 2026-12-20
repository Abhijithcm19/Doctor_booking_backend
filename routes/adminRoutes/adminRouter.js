import { Router } from "express";
const adminRoute = Router();

import * as adminController from "../../controllers/adminController/adminController.js";
import { authenticate, restrictToAdmin } from "../../auth/verifyToken.js";

// Public: the services list is also shown on the patient pages
adminRoute.get("/services", adminController.getAllServices);
adminRoute.post("/login", adminController.adminLogin);

// Every route below needs an admin token
adminRoute.use(authenticate, restrictToAdmin);

//GET
adminRoute.get("/users", adminController.getAllUser);
adminRoute.get("/doctors", adminController.getAllDoctor);
adminRoute.get("/bookings", adminController.getAllBookings);

//POST
adminRoute.post("/services", adminController.createService);

//PUT & DEL

adminRoute.put("/users/block-toggle/:id", adminController.userBockAndUnblock);
adminRoute.put("/services/:id", adminController.updateService);
adminRoute.put("/doctors/:id", adminController.doctorApproval);
adminRoute.delete("/services/:id", adminController.deleteService);

export default adminRoute;
