// WhatsApp Bot Simples
const wppconnect = require('@wppconnect-team/wppconnect');
const path = require('path');
const fs = require('fs');
const csv = require('csv-parse/sync');
const prompt = require('prompt-sync')();

function delay(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function randomDelay() {
  const min = 30000;
  const max = 45000;
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function normalizePhone(phone) {
  if (!phone) return '';
  return String(phone).replace(/\D/g, '');
}

function readContactsCSV(filePath) {
  try {
    const content = fs.readFileSync(filePath, 'utf-8');
    const records = csv.parse(content, {
      columns: true,
      skip_empty_lines: true,
      trim: true,
      relax_column_count: true
    });
    
    const contatos = records
      .map(row => ({
        name: row['Full Name'] || row['Firstname'] || '',
        phone: normalizePhone(row['Phone Number'] || '')
      }))
      .filter(c => c.phone && c.phone.length >= 10);
    
    console.log(`✅ ${contatos.length} contatos carregados do CSV`);
    return contatos;
  } catch (error) {
    console.error('❌ Erro ao ler CSV:', error.message);
    return [];
  }
}

async function sendMessage(client, phone, message) {
  try {
    const chatId = `${phone}@c.us`;
    await client.sendText(chatId, message);
    console.log(`✅ Mensagem enviada para ${phone}`);
    return true;
  } catch (error) {
    console.error(`❌ Erro ao enviar para ${phone}: ${error.message}`);
    return false;
  }
}

// Listar todas as funções e propriedades do cliente (para debug)
function listarFuncoesDisponíveis(client) {
  console.log('\n📋 FUNÇÕES DISPONÍVEIS NO CLIENTE:\n');
  const funcoes = Object.getOwnPropertyNames(Object.getPrototypeOf(client))
    .filter(name => typeof client[name] === 'function')
    .sort();
  
  funcoes.forEach((func, index) => {
    console.log(`  ${index + 1}. ${func}`);
  });
  console.log(`\n✅ Total: ${funcoes.length} funções\n`);
}

const contactsPath = path.join(__dirname, 'contatos.csv');
const contatos = readContactsCSV(contactsPath);

if (contatos.length === 0) {
  console.error('❌ Nenhum contato encontrado no arquivo contatos.csv');
  process.exit(1);
}

// Solicitar mensagem ao usuário
console.log('\n╔═══════════════════════════════════════════════╗');
console.log('║     ⚡ WHATSAPP BOT - ENVIO EM MASSA ⚡      ║');
console.log('╚═══════════════════════════════════════════════╝\n');
console.log(`📋 Total de contatos encontrados: ${contatos.length}\n`);

let mensagem = prompt('📝 DIGITE SUA MENSAGEM AQUI: ');

// Validar se a mensagem não está vazia
while (!mensagem || mensagem.trim() === '') {
  console.log('\n❌ Mensagem não pode estar vazia!');
  mensagem = prompt('📝 DIGITE SUA MENSAGEM AQUI: ');
}

console.log(`\n✅ Mensagem definida: "${mensagem}"`);
console.log(`\n🚀 Iniciando envio para ${contatos.length} contatos...\n`);

wppconnect.create({
  session: 'disparador',
  headless: false,
  autoClose: 0,
  waitForLogin: false,
  logQR: true,
  disableWelcome: false,
  puppeteerOptions: {
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage']
  }
}).then(async (client) => {
  console.log('\n✅ Bot conectado ao WhatsApp\n');
  
  // Aguardar um pouco mais para o WhatsApp WEB carregar completamente
  await delay(5000);
  
  // ✅ VALIDAÇÃO DE FUNÇÕES - Verificar se todas as funções necessárias existem
  console.log('🔍 Verificando disponibilidade das funções...\n');
  
  const funcoes = {
    'sendText': typeof client.sendText === 'function',
    'sendMessage': typeof client.sendMessage === 'function',
    'getChats': typeof client.getChats === 'function',
    'getChatById': typeof client.getChatById === 'function'
  };
  
  let funcoesFaltando = [];
  
  for (const [nome, existe] of Object.entries(funcoes)) {
    if (existe) {
      console.log(`✅ Função ${nome} encontrada`);
    } else {
      console.log(`❌ Função ${nome} NÃO ENCONTRADA`);
      funcoesFaltando.push(nome);
    }
  }
  
  // Se alguma função crítica não foi encontrada, parar
  if (funcoes['sendText'] === false && funcoes['sendMessage'] === false) {
    console.log('\n❌ ERRO CRÍTICO: Nenhum método de envio foi encontrado!');
    console.log('❌ sendText e sendMessage não existem no cliente');
    console.log('💡 Possível solução: Reconecte o QR code ou verifique a versão do wppconnect\n');
    await client.close();
    process.exit(1);
  }
  
  if (funcoesFaltando.length > 0) {
    console.log(`\n⚠️  AVISO: ${funcoesFaltando.length} função(ões) não encontrada(s): ${funcoesFaltando.join(', ')}`);
    console.log('⚠️  O bot pode não funcionar corretamente\n');
  } else {
    console.log('\n✅ Todas as funções necessárias estão disponíveis!\n');
  }
  
  // Mostrar todas as funções disponíveis para debug
  listarFuncoesDisponíveis(client);
  
  let enviados = 0;
  let falhas = 0;

  for (let i = 0; i < contatos.length; i++) {
    const contato = contatos[i];
    console.log(`\n📱 [${i + 1}/${contatos.length}] Enviando para ${contato.name} (${contato.phone})...`);
    
    const sucesso = await sendMessage(client, contato.phone, mensagem);
    
    if (sucesso) {
      enviados++;
    } else {
      falhas++;
    }

    console.log(`📊 Progresso: ${enviados} enviados, ${falhas} falhas`);

    if (i < contatos.length - 1) {
      const espera = randomDelay();
      console.log(`⏳ Aguardando ${(espera / 1000).toFixed(1)} segundos...`);
      await delay(espera);
    }
  }

  console.log(`\n✅ Envio concluído!`);
  console.log(`📊 Total: ${enviados} enviados, ${falhas} falhas`);
  
  fs.writeFileSync(
    path.join(__dirname, 'log.txt'),
    `Enviados: ${enviados}\nFalhas: ${falhas}\nData: ${new Date().toISOString()}`
  );

  await delay(2000);
  await client.close();
  process.exit(0);
}).catch((error) => {
  console.error('❌ Erro ao iniciar bot:', error.message);
  process.exit(1);
});
