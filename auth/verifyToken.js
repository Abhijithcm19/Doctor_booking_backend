import jwt from "jsonwebtoken";
import dotenv from "dotenv";
dotenv.config();

export const authenticate = (req, res, next) => {
  const authToken = req.headers.authorization;

  if (!authToken || !authToken.startsWith("Bearer ")) {
    return res
      .status(401)
      .json({ success: false, message: "No token, authorization denied" });
  }

  const token = authToken.split(" ")[1];

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    req.userId = decoded.userId;
    req.role = decoded.role;
    req.isAdmin = decoded.isAdmin === true;

    next();
  } catch (error) {
    if (error.name === "TokenExpiredError") {
      return res.status(401).json({ message: "Token expired" });
    }
    return res.status(401).json({ success: false, message: "Invalid token" });
  }
};

// Allow the request only when the id in the URL is the logged-in user's own id
export const restrictToSelf = (param) => (req, res, next) => {
  if (!req.userId || req.params[param] !== req.userId) {
    return res
      .status(403)
      .json({ success: false, message: "You're not authorized" });
  }

  next();
};

// Allow the request only with a token issued by the admin login
export const restrictToAdmin = (req, res, next) => {
  if (!req.isAdmin) {
    return res
      .status(403)
      .json({ success: false, message: "You're not authorized" });
  }

  next();
};

export const restrict = (roles) => (req, res, next) => {
  const userRole = req.role;

  if (!roles.includes(userRole)) {
    return res
      .status(403)
      .json({ success: false, message: "You're not authorized" });
  }

  next();
};






// export function verifyToken(req, res, next) {
//   const token = req.headers.authorization;

//   if (!token) {
//     return res.status(401).send({ error: "Unauthorized - Token not provided" });
//   }

//   try {
//     const decoded = jwt.verify(token, process.env.JWT_SECRET);
//     req.user = decoded;
//     next();
//   } catch (error) {
//     return res.status(401).send({ error: "Unauthorized - Invalid token" });
//   }
// }



