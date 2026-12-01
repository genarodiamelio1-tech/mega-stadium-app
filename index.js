const { Client, LocalAuth } = require('whatsapp-web.js');
const qrcode = require('qrcode-terminal');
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
    console.log('Escaneá este código QR con el WhatsApp de la cancha:\n');
    qrcode.generate(qr, { small: true });
});

client.on('ready', () => {
    console.log('¡Servidor y WhatsApp de Mega Stadium conectados y listos!');
});

client.initialize();

// Endpoint que recibe la orden desde el botón de tu página web
app.post('/enviar-masivo', async (req, res) => {
    const { cancha, horario, contactos, telefonos, numbers, lista, numeros } = req.body;

    const listaContactos = numeros || contactos || telefonos || numbers || lista;

    if (!listaContactos || listaContactos.length === 0) {
        return res.status(400).json({ error: "No hay contactos para enviar." });
    }

    const mensaje = req.body.mensaje || `¡Hola! Hay una cancha libre a las ${horario || '14:00'} hs en Mega Stadium (${cancha || 'Cancha 1'}). Avisanos si la querés. ⚽🔥`;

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