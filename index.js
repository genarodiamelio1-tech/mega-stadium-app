const { Client, LocalAuth } = require('whatsapp-web.js');
const qrcode = require('qrcode-terminal');
const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');


const app = express();
app.use(express.json());
app.use(cors());

// Cliente de WhatsApp local (usa la sesión guardada para no pedir QR de nuevo)
const windowsChromePath = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const renderChromePath = '/opt/render/.cache/puppeteer/chrome/linux-146.0.7680.31/chrome-linux64/chrome';

function getChromeExecutablePath() {
    if (fs.existsSync(windowsChromePath)) {
        return windowsChromePath;
    }
    if (fs.existsSync(renderChromePath)) {
        return renderChromePath;
    }
    const puppeteerChromeRoot = '/opt/render/.cache/puppeteer/chrome';
    if (fs.existsSync(puppeteerChromeRoot)) {
        const dirs = fs.readdirSync(puppeteerChromeRoot);
        for (const dir of dirs) {
            const candidate = path.join(puppeteerChromeRoot, dir, 'chrome-linux64', 'chrome');
            if (fs.existsSync(candidate)) {
                return candidate;
            }
        }
    }
    return undefined;
}

const chromeExecutablePath = getChromeExecutablePath();

// Cliente de WhatsApp local (usa la sesión guardada para no pedir QR de nuevo)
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
    // Se incluye 'numeros' para que reciba correctamente la lista enviada desde el modal web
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