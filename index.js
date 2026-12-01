const { Client, LocalAuth } = require('whatsapp-web.js');
const qrcode = require('qrcode-terminal');
const QRCodeImage = require('qrcode');
const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');

const app = express();
app.use(express.json());
app.use(cors());

const windowsChromePath = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';

function findChromeInDir(rootDir) {
    if (!rootDir || !fs.existsSync(rootDir)) return null;

    const directCandidates = [
        path.join(rootDir, 'chrome-linux64', 'chrome'),
        path.join(rootDir, 'chrome', 'linux-146.0.7680.31', 'chrome-linux64', 'chrome')
    ];

    for (const candidate of directCandidates) {
        if (fs.existsSync(candidate)) {
            return candidate;
        }
    }

    const entries = fs.readdirSync(rootDir, { withFileTypes: true });
    for (const entry of entries) {
        if (entry.isDirectory()) {
            const fullPath = path.join(rootDir, entry.name);
            const linuxChrome = path.join(fullPath, 'chrome-linux64', 'chrome');
            if (fs.existsSync(linuxChrome)) {
                return linuxChrome;
            }
            const nested = findChromeInDir(fullPath);
            if (nested) {
                return nested;
            }
        }
    }

    return null;
}

function getChromeExecutablePath() {
    if (fs.existsSync(windowsChromePath)) {
        return windowsChromePath;
    }

    const searchRoots = [
        path.join(__dirname, '.cache', 'puppeteer'),
        path.join(process.cwd(), '.cache', 'puppeteer'),
        '/opt/render/.cache/puppeteer'
    ];

    for (const root of searchRoots) {
        const found = findChromeInDir(root);
        if (found) {
            return found;
        }
    }

    return undefined;
}

const chromeExecutablePath = getChromeExecutablePath();
console.log('Ruta de Chrome detectada:', chromeExecutablePath || 'Por defecto de Puppeteer');

let latestQr = null;
let whatsappReady = false;

// Cliente de WhatsApp
const client = new Client({
    authStrategy: new LocalAuth(),
    puppeteer: {
        ...(chromeExecutablePath ? { executablePath: chromeExecutablePath } : {}),
        headless: true,
        args: [
            '--no-sandbox',
            '--disable-setuid-sandbox',
            '--disable-dev-shm-usage',
            '--no-zygote',
            '--single-process'
        ]
    }
});

client.on('qr', (qr) => {
    latestQr = qr;
    whatsappReady = false;
    console.log('Nuevo QR generado. Abrí /qr en el navegador para escanearlo.');
    qrcode.generate(qr, { small: true });
});

client.on('ready', () => {
    whatsappReady = true;
    latestQr = null;
    console.log('¡Servidor y WhatsApp de Mega Estadium conectados y listos!');
});

client.initialize();

// Ruta para escanear el QR como imagen limpia en el navegador
app.get('/qr', async (req, res) => {
    if (whatsappReady) {
        return res.send('<div style="font-family:sans-serif;text-align:center;margin-top:40px;"><h2>✅ WhatsApp de Mega Estadium ya está conectado y listo.</h2></div>');
    }
    if (!latestQr) {
        return res.send('<div style="font-family:sans-serif;text-align:center;margin-top:40px;"><h3>⏳ Generando QR... Actualizá esta página en 5 segundos.</h3><script>setTimeout(() => location.reload(), 5000);</script></div>');
    }
    const imgDataUrl = await QRCodeImage.toDataURL(latestQr, { width: 320, margin: 2 });
    res.send(`
        <div style="font-family:sans-serif;text-align:center;margin-top:40px;">
            <h2>Escaneá con WhatsApp - Mega Estadium</h2>
            <img src="${imgDataUrl}" alt="QR WhatsApp" />
            <p>Si vence el QR, actualizá la página.</p>
        </div>
    `);
});

// Endpoint que recibe la orden desde el botón de tu página web
app.post('/enviar-masivo', async (req, res) => {
    const { cancha, horario, contactos, telefonos, numbers, lista, numeros } = req.body;

    const listaContactos = numeros || contactos || telefonos || numbers || lista;

    if (!listaContactos || listaContactos.length === 0) {
        return res.status(400).json({ error: "No hay contactos para enviar." });
    }

    const mensaje = req.body.mensaje || `¡Hola! Hay una cancha libre a las ${horario || '14:00'} hs en Mega Estadium (${cancha || 'Cancha 1'}). Avisanos si la querés. ⚽🔥`;

    console.log(`🚀 Disparando envío masivo a ${listaContactos.length} contactos...`);
    let enviados = 0;

    for (const numero of listaContactos) {
        try {
            const formatoNumero = numero.includes('@c.us') ? numero : `${numero}@c.us`;
            await client.sendMessage(formatoNumero, mensaje);
            console.log(`✅ Mensaje enviado con éxito a ${numero}`);
            enviados++;
        } catch (error) {
            console.log(`❌ Error al enviar a ${numero}:`, error);
        }
    }

    res.json({ success: true, totalEnviados: enviados });
});

app.use(express.static(path.join(__dirname, 'public')));
const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
    console.log(`Servidor corriendo en http://localhost:${PORT}`);
});