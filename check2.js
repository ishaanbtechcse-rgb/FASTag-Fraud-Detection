const fs = require("fs");
const csv = require("csv-parser");

let rows = [];

fs.createReadStream("./data/smart_fastag_500_download.csv")
.pipe(csv())
.on("data", row => rows.push(row))
.on("end", () => {

    const vehicleTolls = {};

    rows.forEach(r => {

        if(!vehicleTolls[r.veh]){
            vehicleTolls[r.veh] = new Set();
        }

        vehicleTolls[r.veh].add(r.toll_name);
    });

    Object.entries(vehicleTolls)
        .filter(([veh,tolls]) => tolls.size > 1)
        .slice(0,20)
        .forEach(([veh,tolls]) => {

            console.log(
                veh,
                "=>",
                tolls.size,
                "different tolls"
            );
        });
});