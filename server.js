// Modul bawaan Node.js untuk membuat server lokal dan membaca file proyek.
const http = require('http');
const fs = require('fs');
const path = require('path');

// Semua file yang boleh disajikan berada di folder proyek ini.
const root = __dirname;

// Jenis konten memberi tahu browser cara membaca tiap jenis file.
const mimeTypes = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.png': 'image/png'
};

const server = http.createServer((request, response) => {
    let pathname;
    try {
        // Ambil alamat file yang diminta; URL rusak dibalas dengan HTTP 400.
        pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
    } catch {
        response.writeHead(400);
        response.end('Bad request');
        return;
    }

    // Alamat utama langsung membuka halaman game.
    if (pathname === '/') pathname = '/index.html';

    // Pastikan permintaan tidak bisa keluar dari folder proyek.
    const filePath = path.resolve(root, `.${pathname}`);
    if (!filePath.startsWith(root + path.sep)) {
        response.writeHead(403);
        response.end('Forbidden');
        return;
    }

    // Baca file lalu kirim ke browser, atau beri status error jika gagal.
    fs.readFile(filePath, (error, content) => {
        if (error) {
            response.writeHead(error.code === 'ENOENT' ? 404 : 500);
            response.end(error.code === 'ENOENT' ? 'Not found' : 'Unable to read file');
            return;
        }

        response.writeHead(200, {
            'Content-Type': mimeTypes[path.extname(filePath).toLowerCase()] || 'application/octet-stream',
            'Cache-Control': 'no-store'
        });
        response.end(content);
    });
});

// Server hanya dibuka di komputer sendiri; npm run dev menampilkan alamatnya.
server.listen(3000, '127.0.0.1', () => {
    console.log('Game ready at http://localhost:3000');
});
