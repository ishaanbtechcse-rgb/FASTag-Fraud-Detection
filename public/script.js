if(
localStorage.getItem(
"loggedIn"
)!=="true"
){

window.location=
"login.html";

}
let map = L.map("map").setView([22.5, 78.9], 5);

L.tileLayer(
  "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
  {
    attribution: "© OpenStreetMap"
  }
).addTo(map);

let layers = [];

let currentVehicle = "";
let currentData = [];
let currentEwayBills = [];
let currentRiskScore = 0;
let currentRiskLevel = "";
let currentReasons = [];

async function searchVehicle() {

  const vehicle = document
    .getElementById("vehicleInput")
    .value
    .trim()
    .toUpperCase();
currentVehicle = vehicle;
  if (!vehicle) {
    alert("Enter Vehicle Number");
    return;
  }

  layers.forEach(layer => {
    map.removeLayer(layer);
  });

  layers = [];

  const response =
    await fetch(`/api/search/${vehicle}`);

  const data =
    await response.json();

  if (!data.length) {
    alert("Vehicle not found");
    return;
  }

  data.sort(
    (a, b) =>
      new Date(a.readertme) -
      new Date(b.readertme)
  );

  const tollCount = {};

  data.forEach(row => {

    tollCount[row.toll_name] =
      (tollCount[row.toll_name] || 0) + 1;

  });

  // MARKERS

data.forEach((row, index) => {

  const lat = parseFloat(row.geo_lat);
  const lng = parseFloat(row.geo_long);

  const marker = L.marker([lat, lng]).addTo(map);

  let title = "";

  if (index === 0) {

    title = "🟢 START POINT";

  } else if (index === data.length - 1) {

    title = "🔴 END POINT";

  } else {

    title = "📍 TOLL PLAZA";

  }

  marker.bindPopup(`
    <div style="min-width:230px">

      <h3>${title}</h3>

      <b>${row.toll_name}</b>

      <hr>

      <p>
        ⏰ <b>Crossing Time:</b><br>
        ${row.readertme}
      </p>

      <p>
        🔄 <b>Crossed:</b>
        ${tollCount[row.toll_name]} time(s)
      </p>

    </div>
  `);

  layers.push(marker);

});
 



  // MAPPLS ROAD ROUTES

  for (let i = 0; i < data.length - 1; i++) {

    const lat1 =
      parseFloat(data[i].geo_lat);

    const lon1 =
      parseFloat(data[i].geo_long);

    const lat2 =
      parseFloat(data[i + 1].geo_lat);

    const lon2 =
      parseFloat(data[i + 1].geo_long);

    try {

      const routeResponse =
        await fetch(
          `/api/route?lat1=${lat1}&lon1=${lon1}&lat2=${lat2}&lon2=${lon2}`
        );

      const routeData =
        await routeResponse.json();

      if (
        routeData.routes &&
        routeData.routes.length > 0
      ) {

        const geometry =
          routeData.routes[0].geometry;

        if (
          typeof polyline !== "undefined"
        ) {

          const decoded =
            polyline.decode(
              geometry
            );

          const route =
            L.polyline(
              decoded,
              {
                color: "red",
                weight: 5
              }
            ).addTo(map);

          layers.push(route);

        } else {

          const fallback =
            L.polyline(
              [
                [lat1, lon1],
                [lat2, lon2]
              ],
              {
                color: "orange",
                weight: 4
              }
            ).addTo(map);

          layers.push(fallback);
        }
      }

    } catch (err) {

      console.log(err);

      const fallback =
        L.polyline(
          [
            [lat1, lon1],
            [lat2, lon2]
          ],
          {
            color: "orange",
            weight: 4
          }
        ).addTo(map);

      layers.push(fallback);

    }

  }

  map.fitBounds(
    L.featureGroup(layers)
      .getBounds()
  );

 const ewayResponse =
await fetch(
`/api/eway/${vehicle}`
);

const ewayBills =
await ewayResponse.json();

console.log("EWAY BILLS:");
console.log(ewayBills);

await showAnalysis(
  data,
  tollCount,
  ewayBills
); 
}

async function showAnalysis(
  data,
  tollCount,
  ewayBills
){

  console.log("SHOW ANALYSIS:");
  console.log(ewayBills);

  let reasons = [];
  let riskScore = 0;

  for (let i = 1; i < data.length; i++) {

    const lat1 =
      parseFloat(data[i - 1].geo_lat);

    const lon1 =
      parseFloat(data[i - 1].geo_long);

    const lat2 =
      parseFloat(data[i].geo_lat);

    const lon2 =
      parseFloat(data[i].geo_long);

    const distance =
      getDistanceKm(
        lat1,
        lon1,
        lat2,
        lon2
      );

    // DISTANCE ANOMALY

    if (distance > 300) {

      riskScore += 20;

      reasons.push(
        `Large distance jump (${Math.round(distance)} km)`
      );
    }

    // SPEED ANOMALY

    const t1 =
      new Date(data[i - 1].readertme);

    const t2 =
      new Date(data[i].readertme);

    const hours =
      (t2 - t1) /
      (1000 * 60 * 60);

    if (hours > 0) {

      const speed =
        distance / hours;

      if (speed > 120) {

        riskScore += 30;

        reasons.push(
          `Impossible speed (${Math.round(speed)} km/h)`
        );
      }
    }

    // BEARING ANOMALY

    if (i >= 2) {

      const prevBearing =
        getBearing(
          parseFloat(data[i - 2].geo_lat),
          parseFloat(data[i - 2].geo_long),
          lat1,
          lon1
        );

      const currentBearing =
        getBearing(
          lat1,
          lon1,
          lat2,
          lon2
        );

      let diff =
        Math.abs(
          currentBearing -
          prevBearing
        );

      diff =
        Math.min(
          diff,
          360 - diff
        );

      if (diff > 120) {

        riskScore += 15;

        reasons.push(
          `Sharp bearing change (${Math.round(diff)}°)`
        );
      }
    }
  }

  const uniqueReasons =
    [...new Set(reasons)];
    const startTime = new Date(data[0].readertme);

const endTime = new Date(
  data[data.length - 1].readertme
);

const durationMs = endTime - startTime;

const hours = Math.floor(
  durationMs / (1000 * 60 * 60)
);

const minutes = Math.floor(
  (durationMs % (1000 * 60 * 60)) /
  (1000 * 60)
);
if (
  ewayBills &&
  ewayBills.length === 2
) {

  riskScore += 50;

  reasons.push(
    "Same Vehicle → Two Active E-Way Bills → Two Destinations"
  );

  // PATNA (START)

  const startLat = 25.5941;
  const startLng = 85.1376;

  // DELHI

  const delhiLat = 28.6139;
  const delhiLng = 77.2090;

  // KOCHI

  const kochiLat = 9.9312;
  const kochiLng = 76.2673;

  const startMarker =
    L.marker([startLat, startLng])
      .addTo(map)
      .bindPopup(
        "<b>START POINT</b><br>Patna"
      );

  const delhiMarker =
    L.marker([delhiLat, delhiLng])
      .addTo(map)
      .bindPopup(
        "<b>Destination 1</b><br>Delhi"
      );

  const kochiMarker =
    L.marker([kochiLat, kochiLng])
      .addTo(map)
      .bindPopup(
        "<b>Destination 2</b><br>Kochi"
      );

  layers.push(
    startMarker,
    delhiMarker,
    kochiMarker
  );

  // PATNA -> DELHI ROAD ROUTE

const routeDelhiResponse =
  await fetch(
    `/api/route?lat1=${startLat}&lon1=${startLng}&lat2=${delhiLat}&lon2=${delhiLng}`
  );

const routeDelhiData =
  await routeDelhiResponse.json();
  console.log("DELHI ROUTE");
console.log(routeDelhiData);

if (
  routeDelhiData.routes &&
  routeDelhiData.routes.length > 0
) {

  const decodedDelhi =
    polyline.decode(
      routeDelhiData.routes[0].geometry
    );

  const delhiRoute =
    L.polyline(
      decodedDelhi,
      {
        color: "blue",
        weight: 6
      }
    ).addTo(map);

  layers.push(delhiRoute);
}

// PATNA -> KOCHI ROAD ROUTE

const routeKochiResponse =
  await fetch(
    `/api/route?lat1=${startLat}&lon1=${startLng}&lat2=${kochiLat}&lon2=${kochiLng}`
  );

const routeKochiData =
  await routeKochiResponse.json();
  console.log("KOCHI ROUTE");
console.log(routeKochiData);

if (
  routeKochiData.routes &&
  routeKochiData.routes.length > 0
) {

  const decodedKochi =
    polyline.decode(
      routeKochiData.routes[0].geometry
    );

  const kochiRoute =
    L.polyline(
      decodedKochi,
      {
        color: "purple",
        weight: 6
      }
    ).addTo(map);

  layers.push(kochiRoute);
} 

}  
  let riskLevel = "LOW";

if (riskScore >= 30)
  riskLevel = "MEDIUM";

if (riskScore >= 60)
  riskLevel = "HIGH";

// UPDATE DASHBOARD CARDS

const vehicleCard =
  document.getElementById("vehicleCard");

const hitsCard =
  document.getElementById("hitsCard");

const scoreCard =
  document.getElementById("scoreCard");

const levelCard =
  document.getElementById("levelCard");

if (vehicleCard)
  vehicleCard.innerText =
    data[0].veh;

if (hitsCard)
  hitsCard.innerText =
    data.length;

if (scoreCard)
  scoreCard.innerText =
    riskScore;

if (levelCard) {

  levelCard.innerText =
    riskLevel;

  levelCard.className = "";

  if (riskLevel === "HIGH") {

    levelCard.classList.add(
      "high"
    );

  }
  else if (
    riskLevel === "MEDIUM"
  ) {

    levelCard.classList.add(
      "medium"
    );

  }
  else {

    levelCard.classList.add(
      "low"
    );

  }

}
  let tableRows = "";

  Object.entries(tollCount)
    .sort((a, b) => b[1] - a[1])
    .forEach(([toll, count]) => {

      tableRows += `
        <tr>
          <td>${toll}</td>
          <td>${count}</td>
        </tr>
      `;

    });

  let reasonsHtml = "";

  if (uniqueReasons.length === 0) {

    reasonsHtml =
      "<li>No suspicious movement detected</li>";

  } else {

    uniqueReasons.forEach(reason => {

      reasonsHtml += `
        <li>${reason}</li>
      `;

    });

  }
currentData = data;
currentEwayBills = ewayBills;
currentRiskScore = riskScore;
currentRiskLevel = riskLevel;
currentReasons = uniqueReasons;

  document.getElementById(
    "fraudResult"
  ).innerHTML = `

    <h2>Journey Summary</h2>

<p>

🟢 <b>Start Toll:</b>

${data[0].toll_name}

</p>

<p>

🕒 <b>Start Time:</b>

${startTime.toLocaleString()}

</p>

<br>

<p>

🔴 <b>Destination Toll:</b>

${data[data.length-1].toll_name}

</p>

<p>

🕒 <b>Destination Time:</b>

${endTime.toLocaleString()}

</p>

<br>

<p>

⏱ <b>Total Journey Time:</b>

${hours} hr ${minutes} min

</p>

<hr>

<h2>Vehicle Analysis</h2>

    <p><b>Vehicle:</b> ${data[0].veh}</p>

    <p><b>Total Toll Hits:</b> ${data.length}</p>

    <p><b>Unique Toll Plazas:</b>
    ${Object.keys(tollCount).length}</p>

    <h2 style="
      color:
      ${
        riskLevel === "HIGH"
        ? "red"
        : riskLevel === "MEDIUM"
        ? "orange"
        : "green"
      }
    ">
      Risk Level: ${riskLevel}
    </h2>

    <p><b>Risk Score:</b> ${riskScore}</p>
<h3>Active E-Way Bills</h3>

<ul>
${
ewayBills && ewayBills.length
? ewayBills.map(
e => `
<li>
${e.eway_bill_no}
 :
${e.from_pin}
 →
${e.to_pin} 
</li>
`
).join("")
: "<li>No Active E-Way Bills Found</li>"
}
</ul>
    <h3>Suspicious Factors</h3>

<ul style="text-align:left;">
  ${reasonsHtml}
</ul>

<details
style="
background:#111827;
padding:15px;
border-radius:10px;
margin-top:20px;
margin-bottom:20px;
">

<summary
style="
cursor:pointer;
font-size:18px;
font-weight:bold;
color:#60a5fa;
">

📅 Investigation Timeline
(${data.length} Toll Events)

</summary>

<div style="margin-top:15px;">

${data.map(row=>`

<div
style="
border-left:4px solid #3b82f6;
padding-left:15px;
margin-bottom:15px;
">

<b>${row.readertme}</b>

<br><br>

📍 <b>${row.toll_name}</b>

<br>

Vehicle crossed toll plaza

</div>

`).join("")}

${
ewayBills.length>1
?
`
<div
style="
border-left:5px solid red;
background:#2b0d0d;
padding:15px;
border-radius:8px;
">

<h3 style="color:#ff4d4d;">
🚨 FRAUD DETECTED
</h3>

<ul>

<li>Same Vehicle</li>

<li>Two Active E-Way Bills</li>

<li>Different Destinations</li>

</ul>

</div>
`
:
""
}

</div>

</details>

<h3>Toll Crossing Summary</h3> 

    <table
      border="1"
      style="
      width:100%;
      border-collapse:collapse;
      "
    >

      <tr>
        <th>Toll Plaza</th>
        <th>Times Crossed</th>
      </tr>

      ${tableRows}

    </table>

  `;
}

function getDistanceKm(
  lat1,
  lon1,
  lat2,
  lon2
) {

  const R = 6371;

  const dLat =
    (lat2 - lat1) *
    Math.PI / 180;

  const dLon =
    (lon2 - lon1) *
    Math.PI / 180;

  const a =
    Math.sin(dLat / 2) *
    Math.sin(dLat / 2) +
    Math.cos(lat1 * Math.PI / 180) *
    Math.cos(lat2 * Math.PI / 180) *
    Math.sin(dLon / 2) *
    Math.sin(dLon / 2);

  const c =
    2 *
    Math.atan2(
      Math.sqrt(a),
      Math.sqrt(1 - a)
    );

  return R * c;
}

function getBearing(
  lat1,
  lon1,
  lat2,
  lon2
) {

  const dLon =
    (lon2 - lon1) *
    Math.PI / 180;

  lat1 =
    lat1 *
    Math.PI / 180;

  lat2 =
    lat2 *
    Math.PI / 180;

  const y =
    Math.sin(dLon) *
    Math.cos(lat2);

  const x =
    Math.cos(lat1) *
    Math.sin(lat2) -
    Math.sin(lat1) *
    Math.cos(lat2) *
    Math.cos(dLon);

  let bearing =
    Math.atan2(y, x) *
    180 / Math.PI;

  return (bearing + 360) % 360;
}
function logout(){

localStorage.removeItem(
"loggedIn"
);

window.location=
"login.html";

}
const currentUser =
document.getElementById(
"currentUser"
);

if(currentUser){

currentUser.innerText =
localStorage.getItem(
"username"
);

}
async function downloadReport() {

  if (currentData.length === 0) {
    alert("Please search for a vehicle first.");
    return;
  }

  const { jsPDF } = window.jspdf;
  const doc = new jsPDF();

  let y = 20;

  doc.setFontSize(20);
  doc.text("FASTag Fraud Investigation Report", 20, y);

  y += 15;

  doc.setFontSize(12);

  doc.text(`Vehicle : ${currentVehicle}`, 20, y);
  y += 10;

  doc.text(`Start Toll : ${currentData[0].toll_name}`, 20, y);
  y += 10;

  doc.text(
    `End Toll : ${currentData[currentData.length - 1].toll_name}`,
    20,
    y
  );
  y += 10;

  doc.text(`Total Toll Hits : ${currentData.length}`, 20, y);
  y += 10;

  doc.text(`Risk Score : ${currentRiskScore}`, 20, y);
  y += 10;

  doc.text(`Risk Level : ${currentRiskLevel}`, 20, y);
  y += 15;

  doc.setFontSize(14);
  doc.text("Suspicious Factors", 20, y);
  y += 10;

  if (currentReasons.length === 0) {
    doc.text("No suspicious factors detected.", 25, y);
    y += 10;
  } else {
    currentReasons.forEach(reason => {
      doc.text("• " + reason, 25, y);
      y += 8;
    });
  }

  y += 5;

  doc.setFontSize(14);
  doc.text("Active E-Way Bills", 20, y);
  y += 10;

  if (currentEwayBills.length === 0) {
    doc.text("No Active E-Way Bills", 25, y);
    y += 10;
  } else {
    currentEwayBills.forEach(bill => {
      doc.text(
        `${bill.eway_bill_no} : ${bill.from_pin} → ${bill.to_pin}`,
        25,
        y
      );
      y += 8;
    });
  }

  y += 10;

  doc.setFontSize(14);
  doc.text("AI Recommendation", 20, y);
  y += 10;

  if (currentRiskLevel === "HIGH") {
    doc.text("• Hold Vehicle Immediately", 25, y);
    y += 8;
    doc.text("• Verify Driver Identity", 25, y);
    y += 8;
    doc.text("• Verify Consignment", 25, y);
    y += 8;
    doc.text("• Inform GST Department", 25, y);
  } else if (currentRiskLevel === "MEDIUM") {
    doc.text("• Verify Documents", 25, y);
    y += 8;
    doc.text("• Monitor Vehicle", 25, y);
  } else {
    doc.text("• No Immediate Action Required", 25, y);
  }

  y += 20;

  doc.setFontSize(10);
  doc.text(
    `Generated on: ${new Date().toLocaleString()}`,
    20,
    y
  );

  doc.save(`${currentVehicle}_Investigation_Report.pdf`);
}


