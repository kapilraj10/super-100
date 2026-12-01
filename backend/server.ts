import http from "http";
import connectDB from "./utils/db";
import { initSocketServer } from "./socketServer";
import { app } from "./app";
import cluster from "cluster";
import os from "os";
require("dotenv").config();

// Add global error handler for uncaught exceptions
process.on('uncaughtException', (err) => {
    console.error('Uncaught Exception:', err);
    // Log the error but keep the process running
});

// Add handler for unhandled promise rejections
process.on('unhandledRejection', (reason, promise) => {
    console.error('Unhandled Rejection at:', promise, 'reason:', reason);
    // Log the error but keep the process running
});

if (cluster.isPrimary) {
    // the primary runs the scheduled jobs (live class reminders, notification
    // cleanup — see utils/cron.ts), so it needs its own DB connection
    connectDB().catch(err => {
        console.error('Database connection error (jobs):', err);
    });

    // Get the number of available CPU cores
    const numCPUs = os.cpus().length;

    // Fork workers for each CPU core
    for (let i = 0; i < numCPUs; i++) {
        cluster.fork();
    }

    // Enhanced worker crash handling
    cluster.on('exit', (worker, code, signal) => {
        console.log(`Worker ${worker.process.pid} died with code ${code} and signal ${signal}`);
        console.log('Starting a new worker...');
        cluster.fork();
    });

} else {
    // Worker process
    const server = http.createServer(app);
    // streamed admin videos can be several GB; keep the transfer timeout
    // aligned with the documented reverse-proxy timeout.
    server.requestTimeout = 24 * 60 * 60 * 1000;

    // Wrap server initialization in try-catch
    try {
        initSocketServer(server);

        // Add error handler for the server
        server.on('error', (error) => {
            console.error('Server error:', error);
            // Attempt to recover or restart the server
        });

        // create server
        server.listen(process.env.PORT, () => {
            console.log(`Worker ${process.pid} started - Server is connected with port ${process.env.PORT}`);
            // Wrap database connection in try-catch
            connectDB().catch(err => {
                console.error('Database connection error:', err);
                // Server will continue running even if DB connection fails
            });
        });
    } catch (error) {
        console.error('Server initialization error:', error);
        // Attempt to restart the worker
        process.exit(1); // Cluster will start a new worker
    }
}