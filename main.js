const { app, BrowserWindow, protocol } = require('electron');
const path = require('path');
const url = require('url');

function createWindow() {
    const win = new BrowserWindow({
        width: 1280,
        height: 720,
        title: "Halo Impact: Crimson Siege 3D",
        webPreferences: {
            nodeIntegration: false,
            contextIsolation: true,
            webSecurity: false // 允许加载本地模型文件
        },
        backgroundColor: '#000000'
    });

    // 隐藏默认菜单栏
    win.setMenuBarVisibility(false);

    // 加载 index.html
    win.loadFile('index.html');

    // 调试用：打开开发者工具
    win.webContents.openDevTools();

    // 调试：监听所有控制台消息
    win.webContents.on('console-message', (event, level, message) => {
        console.log('[Renderer Console]', message);
    });

    // 禁用文件拖放
    win.webContents.on('will-navigate', (e, url) => {
        if (url.startsWith('file://')) {
            e.preventDefault();
        }
    });

    // 完全禁用拖放
    win.webContents.on('will-navigate', (event, url) => {
        event.preventDefault();
    });

    win.on('drag-enter', (event) => {
        event.preventDefault();
    });

    win.on('drag-over', (event) => {
        event.preventDefault();
    });

    win.on('drop', (event) => {
        event.preventDefault();
        event.stopPropagation();
    });
}

app.whenReady().then(createWindow);

app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
        app.quit();
    }
});

app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
        createWindow();
    }
});
