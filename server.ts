import dotenv from 'dotenv';
import { createApp } from './api/app';

dotenv.config();

const app = createApp();
const PORT = process.env.PORT || 3000;

const server = app.listen(PORT, () => {
    console.log(`🚀 ActivityFlow is running on http://localhost:${PORT}`);
});

server.on('error', (error: any) => {
    if (error.code === 'EADDRINUSE') {
        console.error(`❌ Port ${PORT} is already in use by another process.`);
        console.error(`👉 Try changing the PORT in your .env file or killing the existing process.`);
        process.exit(1);
    } else {
        console.error('SERVER ERROR:', error);
    }
});
