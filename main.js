const { app, BrowserWindow } = require('electron');
const path = require('path');

function createWindow() {
    console.log('Creating window...');
    const win = new BrowserWindow({
        width: 900,
        height: 700,
        x: 100,
        y: 100,
        webPreferences: {
            nodeIntegration: true,
            contextIsolation: false
        }
    });
    
    const startUrl = path.join(__dirname, 'index.html');
    console.log('Loading file:', startUrl);
    win.loadFile(startUrl);
    
    win.show();
    
    // Open DevTools to see any errors
    win.webContents.openDevTools();
    
    win.on('closed', () => {
        console.log('Window closed');
    });
    
    win.webContents.on('crashed', () => {
        console.error('Renderer process crashed');
    });
    
    console.log('Window shown');
    return win;
}

app.whenReady().then(() => {
    console.log('App whenReady');
    createWindow();
}).catch(err => {
    console.error('Error during startup:', err);
});

app.on('window-all-closed', () => {
    console.log('All windows closed');
    if (process.platform !== 'darwin') app.quit();
});

console.log('Main process started');