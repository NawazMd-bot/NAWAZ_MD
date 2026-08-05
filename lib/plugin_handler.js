const fs = require('fs-extra');
const path = require('path');
const { jidNormalizedUser } = require('@whiskeysockets/baileys');

const plugins = [];

function bot(config, func) {
    config.function = func;
    config.pattern = config.pattern || config.name;
    plugins.push(config);
}

const rmComma = (str) => str.replace(/^,+|,+$/g, '').replace(/,+/g, ',');

const jidToNum = (jid) => jid ? jid.split('@')[0] : '';

// Simple variable storage using botData or a separate file
let pluginVars = {};
const VARS_FILE = path.join(__dirname, '../data/plugin_vars.json');

if (fs.existsSync(VARS_FILE)) {
    try { pluginVars = fs.readJsonSync(VARS_FILE); } catch (e) {}
}

const saveVars = () => fs.writeJsonSync(VARS_FILE, pluginVars);

const getVars = async (id) => pluginVars[id] || {};
const setVar = async (vars, id) => {
    pluginVars[id] = { ...(pluginVars[id] || {}), ...vars };
    saveVars();
};

class MessageWrapper {
    constructor(sock, from, msg, session) {
        this.sock = sock;
        this.from = from;
        this.msg = msg;
        this.session = session;
        this.id = session.userId;
        this.jid = from;
        this.participant = msg.key.participant || from;
        
        const text = (msg.message?.conversation || 
                     msg.message?.extendedTextMessage?.text || 
                     msg.message?.imageMessage?.caption || 
                     msg.message?.videoMessage?.caption || "");
        
        this.text = text;
        this.mention = msg.message?.extendedTextMessage?.contextInfo?.mentionedJid || [];
        
        this.reply_message = null;
        const quoted = msg.message?.extendedTextMessage?.contextInfo?.quotedMessage;
        if (quoted) {
            this.reply_message = {
                jid: msg.message.extendedTextMessage.contextInfo.participant,
                text: quoted.conversation || quoted.extendedTextMessage?.text || "",
                msg: quoted
            };
        }
        
        this.data = msg;
    }

    async send(text, options = {}) {
        return await this.sock.sendMessage(this.from, { text, ...options }, { quoted: this.msg });
    }

    async reply(text) {
        return await this.send(text);
    }
}

async function handlePluginCommand(sock, from, msg, session, commandName, args) {
    const message = new MessageWrapper(sock, from, msg, session);
    const fullText = args.join(' ');
    
    for (const plugin of plugins) {
        const pattern = new RegExp(`^${plugin.pattern.replace('?(.*)', '')}`, 'i');
        if (pattern.test(commandName)) {
            // Check authorization
            if (plugin.fromMe && !session.isOwner) {
                // Skip if owner only
                continue;
            }
            
            try {
                await plugin.function(message, fullText);
                return true;
            } catch (e) {
                console.error(`Plugin error (${plugin.pattern}):`, e);
                await message.send(`❌ Error in plugin: ${e.message}`);
                return true;
            }
        }
    }
    return false;
}

module.exports = {
    bot,
    rmComma,
    jidToNum,
    getVars,
    setVar,
    handlePluginCommand,
    plugins
};
