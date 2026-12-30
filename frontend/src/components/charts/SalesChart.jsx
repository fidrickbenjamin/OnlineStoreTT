import React from "react";

import {
    Chart as ChartJS,
    CategoryScale,
    LinearScale,
    PointElement,
    LineElement,
    Title,
    Tooltip,
    Legend,
} from "chart.js";

import { Line } from "react-chartjs-2";
 


ChartJS.register(
    CategoryScale,
    LinearScale,
    PointElement,
    LineElement,
    Title,
    Tooltip,
    Legend
  );



export default function SalesChart({ salesData }) {
      const options = {
        responsive: true,
        maintainAspectRatio: false,
        interaction: {
            mode: "index",
            intersect: false,
        },
        stacked: false,
        plugins: {
            title:{
                display: true,
                text: "Confirmed paid sales and orders",
            },
        },
    
        scales: {
            y: {
                type: "linear",
                display: true,
                position: "left",
            },
            y1: {
                type: "linear",
                display: true,
                position: "right",
                grid: {
                    drawOnChartArea: false,
                },
            },
        },
    };
    
    const labels = salesData?.map((data) => data?.date);
    
      const data = {
        labels,
        datasets: [ {
            label: "Paid revenue (XCD)",
            data: salesData?.map((data) => data?.sales),
            borderColor: "#198753",
            yAxisID: "y",
        },
        {
            label: "Paid orders",
            data: salesData?.map((data) => data?.numOrders),
            borderColor: "rgb(220,52,69)",
            backgroundColor: "rgba(201,68,82, 0.5)",
            yAxisID: "y1",
        },
    ],
    };
    return <div className="tt-admin-chart"><Line options={options} data={data} /></div>;
}