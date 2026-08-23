const cloudinary = require('cloudinary').v2;
require('dotenv').config();

console.log("CLOUD_NAME:", process.env.CLOUD_NAME);
console.log("CLOUD_API_KEY:", process.env.CLOUD_API_KEY);
console.log("CLOUD_SECRET_KEY (length):", process.env.CLOUD_SECRET_KEY ? process.env.CLOUD_SECRET_KEY.length : 0);

cloudinary.config({
  cloud_name: process.env.CLOUD_NAME ? process.env.CLOUD_NAME.trim() : undefined,
  api_key: process.env.CLOUD_API_KEY ? process.env.CLOUD_API_KEY.trim() : undefined,
  api_secret: process.env.CLOUD_SECRET_KEY ? process.env.CLOUD_SECRET_KEY.trim() : undefined,
});

// Try uploading a 1x1 transparent pixel gif
const base64Image = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";

cloudinary.uploader.upload(base64Image, { folder: "test" })
  .then(result => {
    console.log("\n--- RESULT ---");
    console.log("UPLOAD SUCCESSFUL!");
    console.log("Result URL:", result.secure_url);
    process.exit(0);
  })
  .catch(error => {
    console.log("\n--- RESULT ---");
    console.error("UPLOAD FAILED!");
    console.error(error);
    process.exit(1);
  });
