// Importa as funções do Firebase via CDN (permanece assim, pois o HTML não suporta importação nativa de módulos)
import { initializeApp } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-app.js";
import { getAuth, signInAnonymously, signInWithCustomToken, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js";
import { getFirestore, doc, getDoc, addDoc, setDoc, updateDoc, deleteDoc, onSnapshot, collection, query, where, getDocs, setLogLevel } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";

// Elementos da UI
const UIElements = {
    loadingMessage: document.getElementById('loadingMessage'),
    playerListSection: document.getElementById('playerListSection'),
    playerFormSection: document.getElementById('playerFormSection'),
    playerStatsSection: document.getElementById('playerStatsSection'),
    playerList: document.getElementById('playerList'),
    addPlayerBtn: document.getElementById('addPlayerBtn'),
    playerForm: document.getElementById('playerForm'),
    formTitle: document.getElementById('formTitle'),
    statsPlayerName: document.getElementById('statsPlayerName'),
    noPlayersMessage: document.getElementById('noPlayersMessage'),
    backToPlayersBtn1: document.getElementById('backToPlayersBtn1'),
    backToPlayersBtn2: document.getElementById('backToPlayersBtn2'),
    closeFormBtn: document.getElementById('closeFormBtn'),
    deletePlayerBtn: document.getElementById('deletePlayerBtn'),
    addSessionBtn: document.getElementById('addSessionBtn'),
    sessionForm: document.getElementById('sessionForm'),
    closeSessionFormBtn: document.getElementById('closeSessionFormBtn'),
    firebaseStatusMessage: document.getElementById('firebaseStatusMessage'),
    submitBtn: document.getElementById('submitBtn'),
    alertMessage: document.getElementById('alertMessage'),
    scoutingNotesList: document.getElementById('scoutingNotesList'),
    scoutingNotesContainer: document.getElementById('scoutingNotesContainer'),
    metricsForm: document.getElementById('metricsForm'),
    noNotesMessage: document.getElementById('noNotesMessage'),
};

// Variáveis globais de estado
let db;
let auth;
let userId = null;
let isFirebaseEnabled = false;
let currentPlayerId = null;

// Lista de métricas de análise e suas traduções
const metrics = [
    "passingAccuracy", "tacklingSuccess", "dribbleSuccess", "shootingAccuracy",
    "headeringAbility", "positionalAwareness", "physicalStamina", "offBallMovement",
    "decisionMaking", "leadership"
];

const translatedMetrics = {
    "passingAccuracy": "Precisão de Passe",
    "tacklingSuccess": "Sucesso no Carrinho",
    "dribbleSuccess": "Sucesso no Drible",
    "shootingAccuracy": "Precisão de Chute",
    "headeringAbility": "Habilidade de Cabeceio",
    "positionalAwareness": "Consciência Posicional",
    "physicalStamina": "Resistência Física",
    "offBallMovement": "Movimentação sem a Bola",
    "decisionMaking": "Tomada de Decisão",
    "leadership": "Liderança"
};

// --- Funções de UI ---

const showSection = (sectionId) => {
    Object.values(UIElements).forEach(el => {
        if (el && el.id && el.id.includes('Section')) {
            el.classList.add('hidden');
        }
    });
    UIElements.loadingMessage.classList.add('hidden');
    document.getElementById(sectionId).classList.remove('hidden');
};

const showAlert = (message, type = 'success') => {
    UIElements.alertMessage.textContent = message;
    UIElements.alertMessage.className = `alert-message ${type}`;
    UIElements.alertMessage.classList.remove('hidden');
    setTimeout(() => {
        UIElements.alertMessage.classList.add('hidden');
    }, 3000);
};

const createPlayerCard = (player) => {
    const card = document.createElement('div');
    card.className = 'card cursor-pointer hover:shadow-xl p-6';
    card.innerHTML = `
        <div class="flex items-center space-x-4 mb-4">
            <div class="h-16 w-16 bg-gray-200 rounded-full flex items-center justify-center font-bold text-xl vasco-text-red">
                ${player.playerName ? player.playerName[0] : ''}
            </div>
            <div>
                <h3 class="text-lg md:text-xl font-bold">${player.playerName}</h3>
                <p class="text-sm text-gray-500">${player.playerPos}</p>
            </div>
        </div>
        <button class="w-full mt-4 btn btn-primary" data-id="${player.id}">Ver Estatísticas</button>
    `;
    card.querySelector('button').addEventListener('click', () => showPlayerStats(player));
    return card;
};

const renderPlayerCards = (players) => {
    UIElements.playerList.innerHTML = '';
    if (players.length === 0) {
        UIElements.noPlayersMessage.classList.remove('hidden');
    } else {
        UIElements.noPlayersMessage.classList.add('hidden');
        players.forEach(player => UIElements.playerList.appendChild(createPlayerCard(player)));
    }
};

const renderScoutingNotes = (sessions) => {
    UIElements.scoutingNotesList.innerHTML = '';
    if (sessions.length === 0) {
        UIElements.noNotesMessage.classList.remove('hidden');
    } else {
        UIElements.noNotesMessage.classList.add('hidden');
        sessions.forEach(session => {
            const sessionCard = document.createElement('div');
            sessionCard.className = 'bg-white bg-opacity-70 p-4 rounded-lg shadow relative';
            const notesHtml = `
                <div class="flex justify-between items-center mb-2">
                    <h4 class="font-bold text-lg">Análise de ${session.date}</h4>
                    <button class="text-sm text-red-500 hover:text-red-700 delete-session-btn" data-session-id="${session.id}">Excluir</button>
                </div>
                ${session.game ? `<p class="text-sm font-medium text-gray-600 mb-2">Jogo: ${session.game}</p>` : ''}
                <ul class="space-y-1 text-sm text-gray-700">
                    ${Object.entries(session.metrics).filter(([_, value]) => value > 0).map(([key, value]) => `
                        <li><strong>${translatedMetrics[key]}:</strong> ${value}/10</li>
                    `).join('')}
                </ul>`;
            sessionCard.innerHTML = notesHtml;
            UIElements.scoutingNotesList.appendChild(sessionCard);
        });
    }
};

const createMetricInputs = () => {
    UIElements.metricsForm.innerHTML = metrics.map(metric => `
        <div class="flex flex-col">
            <label class="text-sm">${translatedMetrics[metric]}</label>
            <input type="number" name="${metric}" min="1" max="10" placeholder="1-10" class="w-full p-3 rounded-lg border border-gray-300">
        </div>
    `).join('');
};

const showPlayerStats = (player) => {
    currentPlayerId = player.id;
    window.currentPlayer = player;
    UIElements.statsPlayerName.textContent = player.playerName;
    UIElements.scoutingNotesContainer.classList.remove('hidden');
    UIElements.sessionForm.classList.add('hidden');
    renderScoutingNotes(player.scoutingSessions || []);
    showSection('playerStatsSection');
};

// --- Funções de Dados (Firebase/LocalStorage) ---

const deletePlayer = async () => {
    if (isFirebaseEnabled && currentPlayerId) {
        if (!confirm('Tem certeza que deseja excluir este jogador?')) return;
        try {
            const docRef = doc(db, `/artifacts/${window.appId}/users/${userId}/players`, currentPlayerId);
            await deleteDoc(docRef);
            showAlert('Jogador excluído com sucesso!');
        } catch (error) {
            console.error("Erro ao remover o documento no Firebase: ", error);
            showAlert('Erro ao excluir jogador.', 'error');
        }
    } else if (currentPlayerId) {
        if (!confirm('Tem certeza que deseja excluir este jogador?')) return;
        try {
            const players = JSON.parse(localStorage.getItem('vascoPlayers')) || [];
            const updatedPlayers = players.filter(p => p.id !== currentPlayerId);
            localStorage.setItem('vascoPlayers', JSON.stringify(updatedPlayers));
            renderPlayerCards(updatedPlayers);
            showAlert('Jogador excluído com sucesso!');
        } catch (error) {
            console.error("Erro ao remover no localStorage: ", error);
            showAlert('Erro ao excluir jogador.', 'error');
        }
    }
    showSection('playerListSection');
};

const deleteSession = async (playerId, sessionId) => {
    if (!confirm('Tem certeza que deseja excluir esta análise?')) return;

    if (isFirebaseEnabled && userId) {
        try {
            const docRef = doc(db, `/artifacts/${window.appId}/users/${userId}/players`, playerId);
            const docSnap = await getDoc(docRef);
            if (docSnap.exists()) {
                const existingData = docSnap.data();
                const updatedSessions = existingData.scoutingSessions.filter(s => s.id !== sessionId);
                await updateDoc(docRef, { scoutingSessions: updatedSessions });
                const updatedPlayer = { ...existingData, scoutingSessions: updatedSessions, id: playerId };
                showPlayerStats(updatedPlayer);
                showAlert('Análise excluída com sucesso!');
            }
        } catch (error) {
            console.error("Erro ao excluir análise do Firebase:", error);
            showAlert('Erro ao excluir análise.', 'error');
        }
    } else {
        const players = JSON.parse(localStorage.getItem('vascoPlayers')) || [];
        const playerIndex = players.findIndex(p => p.id === playerId);
        if (playerIndex !== -1) {
            players[playerIndex].scoutingSessions = players[playerIndex].scoutingSessions.filter(s => s.id !== sessionId);
            localStorage.setItem('vascoPlayers', JSON.stringify(players));
            showPlayerStats(players[playerIndex]);
            showAlert('Análise excluída com sucesso!');
        }
    }
};


// --- Listeners de Eventos ---

const setupEventListeners = () => {
    UIElements.addPlayerBtn.addEventListener('click', () => {
        UIElements.formTitle.textContent = 'Adicionar Novo Jogador';
        UIElements.playerForm.reset();
        showSection('playerFormSection');
        if (!isFirebaseEnabled) {
            UIElements.firebaseStatusMessage.classList.remove('hidden');
        } else {
            UIElements.firebaseStatusMessage.classList.add('hidden');
        }
    });

    UIElements.backToPlayersBtn1.addEventListener('click', () => showSection('playerListSection'));
    UIElements.backToPlayersBtn2.addEventListener('click', () => showSection('playerListSection'));
    UIElements.closeFormBtn.addEventListener('click', () => showSection('playerListSection'));
    UIElements.addSessionBtn.addEventListener('click', () => {
        UIElements.scoutingNotesContainer.classList.add('hidden');
        UIElements.sessionForm.classList.remove('hidden');
        createMetricInputs();
    });
    UIElements.closeSessionFormBtn.addEventListener('click', () => {
        UIElements.sessionForm.classList.add('hidden');
        showPlayerStats(window.currentPlayer);
    });
    UIElements.deletePlayerBtn.addEventListener('click', deletePlayer);

    UIElements.scoutingNotesList.addEventListener('click', (e) => {
        if (e.target.classList.contains('delete-session-btn')) {
            const sessionId = e.target.getAttribute('data-session-id');
            deleteSession(currentPlayerId, sessionId);
        }
    });

    UIElements.playerForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const form = e.target;
        const data = Object.fromEntries(new FormData(form).entries());
        const newPlayer = {
            playerName: data.playerName,
            playerPos: data.playerPos,
            scoutingSessions: []
        };
        UIElements.submitBtn.textContent = 'Salvando...';
        UIElements.submitBtn.disabled = true;

        if (isFirebaseEnabled && userId) {
            try {
                await addDoc(collection(db, `/artifacts/${window.appId}/users/${userId}/players`), newPlayer);
                showAlert('Jogador adicionado com sucesso!');
                UIElements.playerForm.reset();
            } catch (error) {
                console.error("Erro ao escrever o documento no Firebase: ", error);
                showAlert('Erro ao adicionar jogador.', 'error');
            }
        } else {
            try {
                const players = JSON.parse(localStorage.getItem('vascoPlayers')) || [];
                players.push({ id: Date.now().toString(), ...newPlayer });
                localStorage.setItem('vascoPlayers', JSON.stringify(players));
                renderPlayerCards(players);
                showAlert('Jogador adicionado com sucesso!');
                UIElements.playerForm.reset();
            } catch (error) {
                console.error("Erro ao salvar no localStorage: ", error);
                showAlert('Erro ao adicionar jogador.', 'error');
            }
        }
        UIElements.submitBtn.textContent = 'Salvar Jogador';
        UIElements.submitBtn.disabled = false;
        showSection('playerListSection');
    });

    UIElements.sessionForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const form = e.target;
        const data = Object.fromEntries(new FormData(form).entries());
        const metricsData = {};
        metrics.forEach(m => {
            const value = parseInt(data[m], 10);
            metricsData[m] = isNaN(value) ? 0 : value;
        });
        const newSession = {
            id: Date.now().toString(),
            date: new Date().toLocaleDateString('pt-BR'),
            game: data.gameName,
            metrics: metricsData
        };

        const saveBtn = document.getElementById('saveSessionBtn');
        saveBtn.textContent = 'Salvando...';
        saveBtn.disabled = true;

        if (isFirebaseEnabled && userId && currentPlayerId) {
            try {
                const docRef = doc(db, `/artifacts/${window.appId}/users/${userId}/players`, currentPlayerId);
                const docSnap = await getDoc(docRef);
                if (docSnap.exists()) {
                    const existingData = docSnap.data();
                    const updatedSessions = [...(existingData.scoutingSessions || []), newSession];
                    await updateDoc(docRef, { scoutingSessions: updatedSessions });
                }
                showAlert('Análise salva com sucesso!');
            } catch (error) {
                console.error("Erro ao adicionar nova sessão no Firebase: ", error);
                showAlert('Erro ao salvar análise.', 'error');
            }
        } else {
            try {
                const players = JSON.parse(localStorage.getItem('vascoPlayers')) || [];
                const playerIndex = players.findIndex(p => p.id === currentPlayerId);
                if (playerIndex !== -1) {
                    players[playerIndex].scoutingSessions = [...(players[playerIndex].scoutingSessions || []), newSession];
                    localStorage.setItem('vascoPlayers', JSON.stringify(players));
                    showPlayerStats(players[playerIndex]);
                    showAlert('Análise salva com sucesso!');
                }
            } catch (error) {
                console.error("Erro ao salvar no localStorage: ", error);
                showAlert('Erro ao salvar análise.', 'error');
            }
        }
        UIElements.sessionForm.classList.add('hidden');
        form.reset();
        saveBtn.textContent = 'Salvar Análise';
        saveBtn.disabled = false;
    });
};

// --- Inicialização da Aplicação ---

window.onload = async () => {
    try {
        if (window.firebaseConfig.apiKey && window.firebaseConfig.apiKey.length > 0) {
            isFirebaseEnabled = true;
            const app = initializeApp(window.firebaseConfig);
            auth = getAuth(app);
            db = getFirestore(app);

            onAuthStateChanged(auth, async (user) => {
                if (user) {
                    userId = user.uid;
                    const playersCollection = collection(db, `/artifacts/${window.appId}/users/${userId}/players`);
                    UIElements.loadingMessage.classList.add('hidden');
                    UIElements.addPlayerBtn.disabled = false;
                    onSnapshot(playersCollection, (snapshot) => {
                        const players = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
                        renderPlayerCards(players);
                    }, (error) => {
                        console.error("Erro ao ouvir a coleção de jogadores do Firebase: ", error);
                        UIElements.firebaseStatusMessage.classList.remove('hidden');
                    });
                } else {
                    try {
                        if (window.initialAuthToken) {
                            await signInWithCustomToken(auth, window.initialAuthToken);
                        } else {
                            await signInAnonymously(auth);
                        }
                    } catch (error) {
                        console.error("Erro de autenticação do Firebase: ", error);
                        handleFirebaseError();
                    }
                }
            });
        } else {
            handleFirebaseError();
        }
        setupEventListeners();
        showSection('playerListSection');
    } catch (error) {
        console.error("Erro fatal ao inicializar o Firebase ou localStorage:", error);
        UIElements.loadingMessage.textContent = 'Erro de carregamento. A aplicação não pode ser executada.';
        UIElements.addPlayerBtn.disabled = true;
    }
};

const handleFirebaseError = () => {
    isFirebaseEnabled = false;
    UIElements.loadingMessage.textContent = 'Firebase não configurado. A aplicação usará o armazenamento local.';
    UIElements.addPlayerBtn.disabled = false;
    const localPlayers = JSON.parse(localStorage.getItem('vascoPlayers')) || [];
    renderPlayerCards(localPlayers);
};