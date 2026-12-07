const express = require('express');
const http = require('http');
const { Server } = require('socket.io');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST']
  }
});

const PORT = process.env.PORT || 3000;
const salas = new Map();

function gerarCodigoSala() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let codigo = '';
  for (let i = 0; i < 6; i++) {
    codigo += chars[Math.floor(Math.random() * chars.length)];
  }
  return salas.has(codigo) ? gerarCodigoSala() : codigo;
}

function resumoSalas() {
  const lista = [];
  for (const [codigo, sala] of salas.entries()) {
    lista.push({
      codigo,
      jogadores: sala.jogadores.size
    });
  }
  return lista;
}

app.get('/', (_req, res) => {
  res.status(200).send('Servidor Vigilia Rubra / Paradoxo Mimesis online.');
});

io.on('connection', (socket) => {
  console.log('Conectado:', socket.id);

  socket.on('listarSalas', () => {
    socket.emit('salasLista', resumoSalas());
  });

  socket.on('criarSala', (dados = {}) => {
    const codigo = gerarCodigoSala();
    const nome = String(dados.nome || 'Sobrevivente').trim().slice(0, 18) || 'Sobrevivente';

    const sala = {
      codigo,
      hostId: socket.id,
      jogadores: new Map()
    };

    sala.jogadores.set(socket.id, {
      id: socket.id,
      nome,
      classe: dados.classe || 'corredora',
      x: 0,
      z: 0,
      yaw: 0
    });

    salas.set(codigo, sala);
    socket.join(codigo);

    socket.emit('salaCriada', { codigo });
    io.emit('salasLista', resumoSalas());
  });

  socket.on('entrarSala', (dados = {}) => {
    const codigo = String(dados.codigo || '').trim().toUpperCase();
    const nome = String(dados.nome || 'Sobrevivente').trim().slice(0, 18) || 'Sobrevivente';
    const sala = salas.get(codigo);

    if (!sala) {
      socket.emit('erroSala', `Sala "${codigo}" não encontrada.`);
      return;
    }

    sala.jogadores.set(socket.id, {
      id: socket.id,
      nome,
      classe: dados.classe || 'corredora',
      x: 0,
      z: 0,
      yaw: 0
    });

    socket.join(codigo);
    socket.emit('salaEntrou', { codigo });

    // Envia quem já estava na sala para o novo jogador
    for (const [id, jogador] of sala.jogadores.entries()) {
      if (id !== socket.id) {
        socket.emit('estadoJogador', jogador);
      }
    }

    io.emit('salasLista', resumoSalas());
  });

  socket.on('atualizarJogador', (dados = {}) => {
    const codigo = String(dados.sala || '').trim().toUpperCase();
    const sala = salas.get(codigo);
    if (!sala || !sala.jogadores.has(socket.id)) return;

    const jogadorAtual = {
      id: socket.id,
      nome: String(dados.nome || 'Sobrevivente').trim().slice(0, 18) || 'Sobrevivente',
      classe: dados.classe || 'corredora',
      x: Number(dados.x) || 0,
      z: Number(dados.z) || 0,
      yaw: Number(dados.yaw) || 0
    };

    sala.jogadores.set(socket.id, jogadorAtual);
    socket.to(codigo).emit('estadoJogador', jogadorAtual);
  });

  socket.on('disconnect', () => {
    for (const [codigo, sala] of salas.entries()) {
      if (sala.jogadores.has(socket.id)) {
        sala.jogadores.delete(socket.id);
        socket.to(codigo).emit('jogadorSaiu', socket.id);

        if (sala.jogadores.size === 0) {
          salas.delete(codigo);
        }
      }
    }
    io.emit('salasLista', resumoSalas());
  });
});

server.listen(PORT, () => {
  console.log(`Servidor rodando na porta ${PORT}`);
});
