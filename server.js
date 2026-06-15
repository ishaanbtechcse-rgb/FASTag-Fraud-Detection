const express = require("express");
const fs = require("fs");
const csv = require("csv-parser");

const app = express();

app.use(express.json());
app.use(express.static("public"));

let rows = [];
let ewayBills = [];

/* ==========================
   LOAD FASTAG CSV
========================== */

fs.createReadStream("./data/smart_fastag_500_download.csv")
  .pipe(csv())
  .on("data", (row) => {
    rows.push(row);
  })
  .on("end", () => {

    console.log("FASTag Records Loaded:", rows.length);
    console.log("First FASTag Row:");
    console.log(rows[0]);

  });

/* ==========================
   LOAD EWAY BILL CSV
========================== */

fs.createReadStream("./data/eway_bills_clean.csv")
  .pipe(csv())
  .on("data", (row) => {
    ewayBills.push(row);
  })
  .on("end", () => {

    console.log("E-Way Bills Loaded:", ewayBills.length);
    console.log("First EWB Row:");
    console.log(ewayBills[0]);

  });

/* ==========================
   FASTAG SEARCH
========================== */

app.get("/api/search/:vehicle", (req, res) => {

  const vehicle =
    req.params.vehicle
      .trim()
      .toUpperCase();

  const result =
    rows.filter(row => {

      const csvVehicle =
        String(row.veh || "")
          .replace(/"/g, "")
          .trim()
          .toUpperCase();

      return csvVehicle === vehicle;

    });

  console.log(
    "FASTag Search:",
    vehicle,
    "Found:",
    result.length
  );

  res.json(result);

});

/* ==========================
   EWAY BILL SEARCH
========================== */

app.get("/api/eway/:vehicle", (req, res) => {

  const vehicle =
    req.params.vehicle
      .trim()
      .toUpperCase();

  const result =
    ewayBills.filter(row => {

      const csvVehicle =
        String(row.vehicle_number || "")
          .replace(/"/g, "")
          .trim()
          .toUpperCase();

      return csvVehicle === vehicle;

    });

  console.log(
    "EWB Search:",
    vehicle,
    "Found:",
    result.length
  );

  res.json(result);

});

/* ==========================
   DEBUG ROUTES
========================== */

app.get("/test", (req, res) => {

  res.json({
    ewayCount: ewayBills.length,
    firstRow: ewayBills[0]
  });

});

app.get("/debug", (req, res) => {

  res.json({
    count: ewayBills.length,
    first: ewayBills[0],
    all: ewayBills
  });

});

/* ==========================
   LOGIN SYSTEM
========================== */

const USERS_FILE = "./public/users.json";

/* REGISTER */

app.post("/api/register", (req, res) => {

  const { username, password } = req.body;

  let users = [];

  if (fs.existsSync(USERS_FILE)) {

    users = JSON.parse(
      fs.readFileSync(USERS_FILE)
    );

  }

  const existingUser =
    users.find(
      user =>
      user.username === username
    );

  if (existingUser) {

    return res.json({
      success: false,
      message: "Username already exists"
    });

  }

  users.push({
    username,
    password
  });

  fs.writeFileSync(
    USERS_FILE,
    JSON.stringify(
      users,
      null,
      2
    )
  );

  res.json({
    success: true
  });

});

/* LOGIN */

app.post("/api/login", (req, res) => {

  const { username, password } = req.body;

  let users = [];

  if (fs.existsSync(USERS_FILE)) {

    users = JSON.parse(
      fs.readFileSync(USERS_FILE)
    );

  }

  const user =
    users.find(
      u =>
      u.username === username &&
      u.password === password
    );

  if (!user) {

    return res.json({
      success: false,
      message: "Invalid Credentials"
    });

  }

  res.json({
    success: true
  }); 

});

/* ==========================
   START SERVER
========================== */
app.get("/api/route", async (req, res) => {

  try {

    const {
      lat1,
      lon1,
      lat2,
      lon2
    } = req.query;

    const MAPPLS_TOKEN =
"2141b46b-66b0-488a-b311-dc073519d64e"; 

    const url =
      `https://apis.mappls.com/advancedmaps/v1/${MAPPLS_TOKEN}/route_adv/driving/${lon1},${lat1};${lon2},${lat2}`;

    const response =
      await fetch(url);

    const data =
      await response.json();

    res.json(data);

  } catch (error) {

    console.log(error);

    res.status(500).json({
      error: error.message
    });

  }

});
app.listen(3000, () => {

  console.log(
    "Server running on port 3000"
  );

});