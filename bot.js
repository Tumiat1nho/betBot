const { Client, GatewayIntentBits, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, SlashCommandBuilder, ModalBuilder, TextInputBuilder, TextInputStyle } = require('discord.js');
require('dotenv').config();

// Bot configuration
const client = new Client({
    intents: [GatewayIntentBits.Guilds]
});

// In-memory storage (no file operations to avoid delays)
const users = new Map();
const games = new Map();

// Commands array
const commands = [
    new SlashCommandBuilder()
        .setName('ping')
        .setDescription('Bot ping test'),

    new SlashCommandBuilder()
        .setName('apostar')
        .setDescription('Place a bet on a game')
        .addStringOption(option =>
            option.setName('gameid')
                .setDescription('The game ID')
                .setRequired(true))
        .addStringOption(option =>
            option.setName('team')
                .setDescription('Team to bet on')
                .setRequired(true)
                .addChoices(
                    { name: 'Team 1', value: 'team1' },
                    { name: 'Team 2', value: 'team2' }
                ))
        .addIntegerOption(option =>
            option.setName('amount')
                .setDescription('Bet amount')
                .setRequired(true)
                .setMinValue(1)),

    new SlashCommandBuilder()
        .setName('balance')
        .setDescription('Check your balance'),

    new SlashCommandBuilder()
        .setName('games')
        .setDescription('List all active games'),

    new SlashCommandBuilder()
        .setName('creategame')
        .setDescription('Create a new game')
        .addStringOption(option =>
            option.setName('team1')
                .setDescription('First team name')
                .setRequired(true))
        .addStringOption(option =>
            option.setName('team2')
                .setDescription('Second team name')
                .setRequired(true)),

    new SlashCommandBuilder()
        .setName('endgame')
        .setDescription('End a game and set winner')
        .addStringOption(option =>
            option.setName('gameid')
                .setDescription('The game ID')
                .setRequired(true))
        .addStringOption(option =>
            option.setName('winner')
                .setDescription('Winning team')
                .setRequired(true)
                .addChoices(
                    { name: 'Team 1', value: 'team1' },
                    { name: 'Team 2', value: 'team2' }
                )),

    new SlashCommandBuilder()
        .setName('help')
        .setDescription('Show all available commands')
];

// Bot ready
client.once('ready', async () => {
    console.log(`✅ Bot logged in as ${client.user.tag}`);
    console.log(`🏠 Bot is in ${client.guilds.cache.size} servers`);
    
    try {
        console.log('🔄 Refreshing application (/) commands...');
        await client.application.commands.set(commands);
        console.log('✅ Successfully reloaded application (/) commands.');
    } catch (error) {
        console.error('❌ Error refreshing commands:', error);
    }
});

// Interaction handler
client.on('interactionCreate', async interaction => {
    if (interaction.isChatInputCommand()) {
        const { commandName, user, guildId } = interaction;

        // Initialize user if not exists
        if (!users.has(user.id)) {
            users.set(user.id, { balance: 1000, bets: [] });
        }

        switch (commandName) {
            case 'ping':
                await interaction.reply('🏓 Pong!');
                break;

            case 'balance':
                const balance = users.get(user.id).balance;
                await interaction.reply(`💰 Your balance: **${balance}** coins`);
                break;

            case 'games':
                if (games.size === 0) {
                    await interaction.reply('🎮 No active games at the moment.');
                    return;
                }

                const gamesList = Array.from(games.entries()).map(([id, game]) => {
                    return `**ID:** ${id}\n**Teams:** ${game.team1} vs ${game.team2}\n**Status:** ${game.status}`;
                }).join('\n\n');

                const embed = new EmbedBuilder()
                    .setTitle('🎮 Active Games')
                    .setDescription(gamesList)
                    .setColor(0x00ff00);

                await interaction.reply({ embeds: [embed] });
                break;

            case 'apostar':
                const gameId = interaction.options.getString('gameid');
                const team = interaction.options.getString('team');
                const amount = interaction.options.getInteger('amount');

                if (!games.has(gameId)) {
                    await interaction.reply('❌ Game not found!');
                    return;
                }

                const game = games.get(gameId);
                if (game.status !== 'active') {
                    await interaction.reply('❌ This game is not accepting bets!');
                    return;
                }

                const userData = users.get(user.id);
                if (userData.balance < amount) {
                    await interaction.reply('❌ Insufficient balance!');
                    return;
                }

                // Check if user already bet on this game
                const existingBet = userData.bets.find(bet => bet.gameId === gameId);
                if (existingBet) {
                    await interaction.reply('❌ You already placed a bet on this game!');
                    return;
                }

                // Place bet
                userData.balance -= amount;
                userData.bets.push({ gameId, team, amount });

                // Add to game bets
                if (!game.bets) game.bets = { team1: [], team2: [] };
                game.bets[team].push({ userId: user.id, amount });

                await interaction.reply(`✅ Bet placed! **${amount}** coins on **${team === 'team1' ? game.team1 : game.team2}**`);
                break;

            case 'creategame':
                const team1 = interaction.options.getString('team1');
                const team2 = interaction.options.getString('team2');
                const newGameId = Date.now().toString();

                games.set(newGameId, {
                    id: newGameId,
                    team1,
                    team2,
                    status: 'active',
                    bets: { team1: [], team2: [] },
                    createdBy: user.id
                });

                try {
                    // Create betting buttons
                    const row = new ActionRowBuilder()
                        .addComponents(
                            new ButtonBuilder()
                                .setCustomId(`bet_${newGameId}_team1`)
                                .setLabel(`Bet on ${team1}`)
                                .setStyle(ButtonStyle.Primary),
                            new ButtonBuilder()
                                .setCustomId(`bet_${newGameId}_team2`)
                                .setLabel(`Bet on ${team2}`)
                                .setStyle(ButtonStyle.Danger)
                        );

                    await interaction.reply(`🎮 **Novo Jogo Criado!**\n\n**Times:** ${team1} vs ${team2}\n\n*Carregando botões...*`);

                    setTimeout(async () => {
                        try {
                            await interaction.editReply({
                                content: `🎮 **Jogo Criado!**\n\n**Times:** ${team1} vs ${team2}\n**ID:** ${newGameId}\n\nUse os botões abaixo para apostar rapidamente!`,
                                components: [row]
                            });
                        } catch (error) {
                            console.error('Erro ao adicionar botões:', error);
                            await interaction.editReply(`🎮 **Jogo Criado!**\n\n**Times:** ${team1} vs ${team2}\n**ID:** ${newGameId}\n\n*Erro nos botões, mas o jogo foi criado!*`);
                        }
                    }, 1000);

                } catch (error) {
                    console.error('Erro na criação do jogo:', error);
                    await interaction.reply(`❌ Erro ao criar o jogo: ${error.message}`);
                }
                break;

            case 'endgame':
                const endGameId = interaction.options.getString('gameid');
                const winner = interaction.options.getString('winner');

                if (!games.has(endGameId)) {
                    await interaction.reply('❌ Game not found!');
                    return;
                }

                const endGame = games.get(endGameId);
                if (endGame.status !== 'active') {
                    await interaction.reply('❌ This game is already finished!');
                    return;
                }

                // End game and distribute winnings
                endGame.status = 'finished';
                endGame.winner = winner;

                // Calculate and distribute winnings
                const winnerBets = endGame.bets[winner] || [];
                const loserBets = endGame.bets[winner === 'team1' ? 'team2' : 'team1'] || [];
                
                const totalWinnerAmount = winnerBets.reduce((sum, bet) => sum + bet.amount, 0);
                const totalLoserAmount = loserBets.reduce((sum, bet) => sum + bet.amount, 0);
                const totalPool = totalWinnerAmount + totalLoserAmount;

                winnerBets.forEach(bet => {
                    const userData = users.get(bet.userId);
                    if (userData) {
                        const winnings = totalPool > 0 ? Math.floor((bet.amount / totalWinnerAmount) * totalPool) : bet.amount;
                        userData.balance += winnings;
                    }
                });

                games.delete(endGameId);

                await interaction.reply(`🏆 Game ended! **${winner === 'team1' ? endGame.team1 : endGame.team2}** wins!\n\nWinnings have been distributed to winners.`);
                break;

            case 'help':
                const helpEmbed = new EmbedBuilder()
                    .setTitle('🤖 Bot Commands')
                    .setDescription(`
                    **/ping** - Test bot connectivity
                    **/balance** - Check your coin balance
                    **/games** - List all active games
                    **/apostar** - Place a bet on a game
                    **/creategame** - Create a new betting game
                    **/endgame** - End a game and set winner
                    **/help** - Show this help message
                    `)
                    .setColor(0x0099ff);

                await interaction.reply({ embeds: [helpEmbed] });
                break;
        }
    }
});

client.login(process.env.DISCORD_TOKEN);