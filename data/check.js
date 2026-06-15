const fs = require("fs");
const csv = require("csv-parser");

let rows = [];

fs.createReadStream("./data/smart_fastag_500_download.csv")
  .pipe(csv())
  .on("data", row => rows.push(row))
  .on("end", () => {

    const count = {};

    rows.forEach(r => {
      count[r.veh] = (count[r.veh] || 0) + 1;
    });

    console.log(
      Object.entries(count)
        .filter(x => x[1] > 1)
        .sort((a,b) => b[1] - a[1])
        .slice(0,20)
    );
  });