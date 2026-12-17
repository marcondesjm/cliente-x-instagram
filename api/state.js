import { adminEditorialQueue } from '../lib/editorial-approval.js';
import pinterestHandler from '../lib/pinterest-api.js';
import licensedMediaHandler from '../lib/licensed-media-api.js';
import {watchdogQuotaWait} from '../lib/watchdog-quota-wait.js';
import {illustratedStockSummary} from '../lib/illustrated-stock-summary.js';
import claudeControlHandler from "../lib/claude-api.js";
import { educationCollectionDiagnostics } from '../lib/education-collection.js';
import { visualReadyPacks, requiresBibleIllustrations } from '../lib/bible-visual-standard.js';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { createHmac, timingSafeEqual } from 'node:crypto';
import {
  clearSessionCookie,
  configuredAdminEmail,
  createSessionCookie,
  canAccessAccount,
  getSession,
  hasAdminConfig,
  isOwner,
  publicUsers,
  validateLogin
} from '../lib/auth.js';
import { accountFromQuery, normalizeAccountKey, requireConfiguredAccount } from '../lib/accounts.js';
import { onboardingIdentity, starterPacks } from '../lib/account-onboarding.js';
import { normalizeBriefingLogo } from '../docs/briefing-logo.js';
import { commitConfigBatch } from '../lib/github-config-batch.js';
import { analyzeBrandDocument } from '../lib/brand-analysis.js';
import { EDITORIAL_SOURCES, normalizeEditorialSources, researchFreshEditorialPacks } from '../lib/editorial-research.js';
import Stripe from 'stripe';
import { loadRadarCollectionHealth } from '../lib/radar-health.js';
import { GROWTH_FILE, updateGrowthRecord, normalizeGrowthPlan } from '../lib/growth-plan.js';
import { educationEnabled, educationPreview } from '../lib/education-strategy.js';
import { educationEvidence, recentComparisonStartDate } from '../lib/education-evidence.js';
import { loadPerformanceInsights } from './private-metrics.js';
import { educationLearningModel } from '../lib/education-learning.js';
import { saveInstagramGithubSecrets } from '../lib/github-secrets.js';
import { FACEBOOK_HISTORY_PATH, loadFacebookPublications } from '../lib/facebook-publication-history.js';
import { FOFINHA_ACK_TEXT, fofinhaAckEnabled, fofinhaAckEvent } from '../lib/fofinha-ack.js';

const ROOT = process.cwd();
const CONTENT_PATH = join(ROOT, 'automation', 'instagram-template', 'config', 'content-packs.json');
const ACCOUNTS_PATH = join(ROOT, 'automation', 'instagram-template', 'config', 'accounts.json');
const SCHEDULED_POSTS_PATH = join(ROOT, 'automation', 'instagram-template', 'config', 'scheduled-posts.json');
const WEEKLY_PROGRAMS_PATH = join(ROOT, 'automation', 'instagram-template', 'config', 'weekly-programs.json');
const WATCHDOG_ERRORS_PATH = join(ROOT, 'automation', 'instagram-template', 'config', 'watchdog-errors.json');
const DIRECT_AUTOMATIONS_PATH = join(ROOT, 'automation', 'instagram-template', 'config', 'direct-automations.json');
const BIO_PAGE_PATH = join(ROOT, 'automation', 'instagram-template', 'config', 'bio-page.json');
const PUBLICATION_HISTORY_PATH = join(ROOT, 'automation', 'instagram-template', 'config', 'publication-history.json');
const PUBLISHED_SLOTS_PATH = join(ROOT, 'automation', 'instagram-template', 'config', 'published-slots.json');
const OWNER = 'marcondesjm';
const REPO = 'cliente-x-instagram';
const ACCOUNTS_FILE_PATH = 'automation/instagram-template/config/accounts.json';
const CONTENT_FILE_PATH = 'automation/instagram-template/config/content-packs.json';
const SCHEDULED_FILE_PATH = 'automation/instagram-template/config/scheduled-posts.json';
const WEEKLY_PROGRAMS_FILE_PATH = 'automation/instagram-template/config/weekly-programs.json';
const WATCHDOG_ERRORS_FILE_PATH = 'automation/instagram-template/config/watchdog-errors.json';
const DIRECT_AUTOMATIONS_FILE_PATH = 'automation/instagram-template/config/direct-automations.json';
const BIO_PAGE_FILE_PATH = 'automation/instagram-template/config/bio-page.json';
const PUBLICATION_HISTORY_FILE_PATH = 'automation/instagram-template/config/publication-history.json';
const PUBLISHED_SLOTS_FILE_PATH = 'automation/instagram-template/config/published-slots.json';
const DIRECT_DELIVERY_RETENTION_MS = 30 * 24 * 60 * 60 * 1000;
const FORCE_WATCHDOG_FILE_PATH = '.github/force-instagram-watchdog.txt';
const WATCHDOG_RECOVERY_REQUEST_FILE_PATH = 'automation/instagram-template/config/watchdog-recovery-request.json';
const VERCEL_PROJECT_ID = process.env.VERCEL_PROJECT_ID || 'prj_AVyS8LGjVuhUOxkpfZZwOF5vMmPj';
const VERCEL_TEAM_ID = process.env.VERCEL_TEAM_ID || 'team_T4Th6hb1UxtrbtcWfLxlWNRQ';
const VERCEL_PROJECT_NAME = process.env.VERCEL_PROJECT_NAME || 'cliente-x-instagram';
const ACTIVE_VERSION = {
  name: 'nerion-social-stable',
  label: 'Versão estável',
  appVersion: 'v6.11',
  status: 'funcionando',
  stableCommit: 'a7757cfd',
  stableCommitUrl: 'https://github.com/marcondesjm/cliente-x-instagram/commit/a7757cfd',
  description: 'Plataforma estável com agenda sincronizada, Radar oficial, vigia em nuvem e aprendizado adaptativo v1.2 com evidência de distribuição.'
};
const MAINTENANCE = {
  githubToken: {
    label: 'GitHub token do Vercel',
    env: 'GITHUB_TOKEN',
    expiresAt: '2026-11-26',
    status: 'ativo; renovar antes de 26/11/2026',
    action: 'Criar outro fine-grained token no GitHub com Actions e Contents read/write para marcondesjm/cliente-x-instagram, atualizar GITHUB_TOKEN no Vercel Production e redeployar.'
  },
  metaToken: {
    label: 'Token Meta/Instagram',
    env: 'CLIENTE_X_INSTAGRAM_ACCESS_TOKEN',
    status: 'reativar se a Meta negar publicação ou métricas',
    action: 'Gerar novo token na Meta, trocar CLIENTE_X_INSTAGRAM_ACCESS_TOKEN no Vercel e nos GitHub Secrets, depois testar /api/private-metrics e Publicar agora.'
  },
  note: 'Por segurança, o dashboard mostra o que renovar, mas não exibe nem edita valores de tokens.'
};
function accessConfigForAccount(account) {
  const accessTokenEnv = account?.accessTokenEnv || 'CLIENTE_X_INSTAGRAM_ACCESS_TOKEN';
  const messagingTokenEnv = accessTokenEnv.replace(/_INSTAGRAM_ACCESS_TOKEN$/, '_INSTAGRAM_MESSAGING_ACCESS_TOKEN');
  const userIdEnv = account?.userIdEnv || 'CLIENTE_X_INSTAGRAM_USER_ID';
  const imgbbKeyEnv = account?.imgbbKeyEnv || 'IMGBB_API_KEY';
  const username = account?.expectedUsername || 'marcondes.machado.oficial';
  const accountKey = account?.account || 'cliente-x';
  const threadsPrefix = accessTokenEnv.replace(/_INSTAGRAM_ACCESS_TOKEN$/, '');
  const threadsTokenEnv = `${threadsPrefix}_THREADS_ACCESS_TOKEN`;
  const threadsUserIdEnv = `${threadsPrefix}_THREADS_USER_ID`;

  return [
  {
    platform: 'GitHub',
    account: 'marcondesjm',
    project: 'marcondesjm/cliente-x-instagram',
    purpose: 'Disparar GitHub Actions e gravar agenda/conteúdo pelo painel.',
    envKeys: ['GITHUB_TOKEN'],
    managementUrl: 'https://github.com/settings/personal-access-tokens',
    secondaryUrl: 'https://github.com/marcondesjm/cliente-x-instagram/actions/workflows/instagram-feed-cliente-x.yml',
    status: 'Token fine-grained com Actions read/write e Contents read/write.',
    action: 'Quando vencer, criar novo token para este repositório, trocar GITHUB_TOKEN no Vercel Production e redeployar.',
    expiresAt: '2026-11-26'
  },
  {
    platform: 'Vercel',
    account: 'marcondes-machados-projects',
    project: 'cliente-x-instagram',
    purpose: 'Hospedar o painel protegido e guardar variáveis de produção.',
    envKeys: [
      'VERCEL_TOKEN',
      'GITHUB_TOKEN',
      imgbbKeyEnv,
      accessTokenEnv,
      userIdEnv,
      'ADMIN_EMAIL',
      'ADMIN_PASSWORD',
      'ADMIN_SESSION_SECRET'
    ],
    managementUrl: 'https://vercel.com/marcondes-machados-projects/cliente-x-instagram/settings/environment-variables',
    secondaryUrl: 'https://cliente-x-instagram.vercel.app',
    status: 'Produção em cliente-x-instagram.vercel.app.',
    action: 'Alterar variáveis em Production e criar novo deploy para aplicar.'
  },
  {
    platform: 'Stripe',
    account: 'Plataforma SaaS',
    project: 'Assinaturas recorrentes',
    purpose: 'Criar checkout, receber webhooks e ativar ou pausar clientes conforme o pagamento.',
    envKeys: ['STRIPE_SECRET_KEY', 'STRIPE_WEBHOOK_SECRET', 'STRIPE_PRICE_STARTER', 'STRIPE_PRICE_PROFESSIONAL', 'STRIPE_PRICE_AGENCY'],
    managementUrl: 'https://dashboard.stripe.com/apikeys',
    secondaryUrl: 'https://dashboard.stripe.com/webhooks',
    status: 'Configure primeiro em modo de teste e valide o webhook antes de usar cobrancas reais.',
    action: 'Cadastre os tres precos recorrentes e aponte o webhook para /api/state?billing=webhook.'
  },
  {
    platform: 'Meta',
    account: username,
    project: 'Instagram Graph API',
    purpose: 'Autorizar publicação, métricas e automação de comentários para o Direct.',
    envKeys: [accessTokenEnv, messagingTokenEnv, userIdEnv, 'INSTAGRAM_APP_ID', 'INSTAGRAM_APP_SECRET', 'INSTAGRAM_WEBHOOK_VERIFY_TOKEN'],
    managementUrl: 'https://developers.facebook.com/tools/explorer/',
    secondaryUrl: 'https://developers.facebook.com/apps/',
    status: 'Usado pelas rotas de publicação e métricas privadas.',
    action: 'Se a Meta bloquear ou expirar o token, gerar novo token, trocar no Vercel e nos GitHub Secrets, depois testar métricas.'
  },
  {
    platform: 'Instagram',
    account: username,
    project: 'Conta profissional conectada ao Meta',
    purpose: 'Destino final das publicações automatizadas.',
    envKeys: [userIdEnv],
    managementUrl: `https://www.instagram.com/${username}/`,
    secondaryUrl: 'https://business.facebook.com/latest/settings/instagram_accounts',
    status: `Conta esperada pelo projeto: ${username}.`,
    action: `Se trocar a conta, atualizar ${userIdEnv} e validar o usuário antes de publicar.`
  },
  {
    platform: 'Threads',
    account: username,
    project: 'Threads API',
    purpose: 'Publicar textos, imagens e carrosseis com texto adaptado para ate 500 caracteres.',
    envKeys: ['THREADS_APP_ID', 'THREADS_APP_SECRET', threadsTokenEnv, threadsUserIdEnv],
    managementUrl: 'https://developers.facebook.com/apps/',
    secondaryUrl: `/api/state?threads=connect&account=${encodeURIComponent(accountKey)}`,
    secondaryLabel: 'Conectar Threads',
    testAction: 'publish-threads-test',
    status: process.env[threadsTokenEnv] && process.env[threadsUserIdEnv] ? 'Conta Threads conectada.' : 'Aguardando autorização OAuth.',
    action: 'Cadastre o App ID e App Secret, salve, faça o redeploy e clique em Conectar Threads.'
  }
];
}
const SECRET_KEYS = [
  'VERCEL_TOKEN',
  'GITHUB_TOKEN',
  'IMGBB_API_KEY',
  'ADMIN_EMAIL',
  'ADMIN_PASSWORD',
  'ADMIN_USERS_JSON',
  'STRIPE_SECRET_KEY',
  'STRIPE_WEBHOOK_SECRET',
  'STRIPE_PRICE_STARTER',
  'STRIPE_PRICE_PROFESSIONAL',
  'STRIPE_PRICE_AGENCY'
  ,'THREADS_APP_ID'
  ,'THREADS_APP_SECRET'
  ,'INSTAGRAM_APP_ID'
  ,'INSTAGRAM_WEBHOOK_VERIFY_TOKEN'
  ,'INSTAGRAM_APP_SECRET'
];
const EDITABLE_SECRET_KEYS = new Set([
  'VERCEL_TOKEN',
  'GITHUB_TOKEN',
  'CLIENTE_X_INSTAGRAM_ACCESS_TOKEN',
  'CLIENTE_X_INSTAGRAM_MESSAGING_ACCESS_TOKEN',
  'CLIENTE_X_INSTAGRAM_USER_ID',
  'IMGBB_API_KEY',
  'ADMIN_EMAIL',
  'ADMIN_PASSWORD',
  'ADMIN_USERS_JSON',
  'ADMIN_SESSION_SECRET',
  'STRIPE_SECRET_KEY',
  'STRIPE_WEBHOOK_SECRET',
  'STRIPE_PRICE_STARTER',
  'STRIPE_PRICE_PROFESSIONAL',
  'STRIPE_PRICE_AGENCY'
  ,'THREADS_APP_ID'
  ,'THREADS_APP_SECRET'
  ,'INSTAGRAM_APP_ID'
  ,'INSTAGRAM_WEBHOOK_VERIFY_TOKEN'
  ,'INSTAGRAM_APP_SECRET'
]);

function accountSecretKeys(accounts = readJson(ACCOUNTS_PATH)) {
  return accounts.flatMap((account) => [
    account.accessTokenEnv,
    account.accessTokenEnv.replace(/_INSTAGRAM_ACCESS_TOKEN$/, '_INSTAGRAM_MESSAGING_ACCESS_TOKEN'),
    account.userIdEnv,
    account.imgbbKeyEnv,
    `${account.accessTokenEnv.replace(/_INSTAGRAM_ACCESS_TOKEN$/, '')}_THREADS_ACCESS_TOKEN`,
    `${account.accessTokenEnv.replace(/_INSTAGRAM_ACCESS_TOKEN$/, '')}_THREADS_USER_ID`
  ]).filter(Boolean);
}

function isEditableSecretKey(key) {
  return EDITABLE_SECRET_KEYS.has(key) ||
    accountSecretKeys().includes(key) ||
    /^[A-Z0-9_]+_(INSTAGRAM_ACCESS_TOKEN|INSTAGRAM_MESSAGING_ACCESS_TOKEN|INSTAGRAM_USER_ID|THREADS_ACCESS_TOKEN|THREADS_USER_ID|IMGBB_API_KEY)$/.test(key);
}

function accountEnvRole(key) {
  const accounts = readJson(ACCOUNTS_PATH);
  const account = accounts.find((item) => (
    item.accessTokenEnv === key ||
    item.accessTokenEnv.replace(/_INSTAGRAM_ACCESS_TOKEN$/, '_INSTAGRAM_MESSAGING_ACCESS_TOKEN') === key ||
    item.userIdEnv === key ||
    item.imgbbKeyEnv === key
  ));
  if (!account) {
    if (key.endsWith('_INSTAGRAM_MESSAGING_ACCESS_TOKEN')) return { role: 'instagram-messaging-token', account: null };
    if (key.endsWith('_INSTAGRAM_ACCESS_TOKEN')) return { role: 'instagram-token', account: null };
    if (key.endsWith('_INSTAGRAM_USER_ID')) return { role: 'instagram-user-id', account: null };
    if (key.endsWith('_IMGBB_API_KEY')) return { role: 'imgbb-key', account: null };
    return { role: null, account: null };
  }
  if (account.accessTokenEnv.replace(/_INSTAGRAM_ACCESS_TOKEN$/, '_INSTAGRAM_MESSAGING_ACCESS_TOKEN') === key) return { role: 'instagram-messaging-token', account };
  if (account.accessTokenEnv === key) return { role: 'instagram-token', account };
  if (account.userIdEnv === key) return { role: 'instagram-user-id', account };
  if (account.imgbbKeyEnv === key) return { role: 'imgbb-key', account };
  return { role: null, account };
}

function accountForSecretKey(accounts, key) {
  return accounts.find((account) => (
    account.accessTokenEnv === key ||
    account.accessTokenEnv.replace(/_INSTAGRAM_ACCESS_TOKEN$/, '_INSTAGRAM_MESSAGING_ACCESS_TOKEN') === key ||
    account.userIdEnv === key ||
    account.imgbbKeyEnv === key ||
    `${account.accessTokenEnv.replace(/_INSTAGRAM_ACCESS_TOKEN$/, '')}_THREADS_ACCESS_TOKEN` === key ||
    `${account.accessTokenEnv.replace(/_INSTAGRAM_ACCESS_TOKEN$/, '')}_THREADS_USER_ID` === key
  ));
}

function canManageSecret(session, key, accounts = []) {
  if (isOwner(session)) return true;
  const account = accountForSecretKey(accounts, key);
  return Boolean(account && canAccessAccount(session, account));
}

function readJson(path) {
  return JSON.parse(readFileSync(path, 'utf8').replace(/^\uFEFF/, ''));
}

function normalizeCaption(text = '') {
  return text.replace(/\s+/g, ' ').trim();
}

function cronToBrtTime(cron) {
  const [minute, hour] = cron.split(' ').map(Number);
  const brtHour = (hour + 21) % 24;
  return `${String(brtHour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

function saoPauloParts(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  }).formatToParts(date);
  return Object.fromEntries(parts.map((part) => [part.type, part.value]));
}

function todaySaoPaulo() {
  const parts = saoPauloParts();
  return `${parts.year}-${parts.month}-${parts.day}`;
}

function addDaysToDateString(dateString, days = 1) {
  const [year, month, day] = String(dateString || todaySaoPaulo()).split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day + days, 15, 0, 0));
  return date.toISOString().slice(0, 10);
}

function tomorrowSaoPaulo() {
  return addDaysToDateString(todaySaoPaulo(), 1);
}

function weekdaySaoPaulo(dateString = todaySaoPaulo()) {
  const [year, month, day] = dateString.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day, 15, 0, 0)).getUTCDay();
}

function brtDateAndTime(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return { date: '', time: '' };
  const parts = saoPauloParts(date);
  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    time: `${parts.hour}:${parts.minute}`
  };
}

function daysSinceEpoch(dateString) {
  const [year, month, day] = dateString.split('-').map(Number);
  return Math.floor(Date.UTC(year, month - 1, day) / 86_400_000);
}

function pickDailyIndex(items, dateString, slotIndex = 0) {
  if (!items.length) return -1;
  return (daysSinceEpoch(dateString) + slotIndex) % items.length;
}

function compactText(text = '', maxLength = 150) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLength) return clean;
  const sliced = clean.slice(0, maxLength);
  const cut = sliced.lastIndexOf(' ');
  return `${sliced.slice(0, cut > 80 ? cut : maxLength).trim()}...`;
}

function plannedModeForSlot(account = {}, slotIndex = 0) {
  const reelSlots = new Set((account.reelScheduleSlots || []).map(Number).filter(Number.isInteger));
  return reelSlots.has(Number(slotIndex)) ? 'reel + story' : 'feed + story';
}

function activeWeeklyProgramsForDate(programs = [], dateString = todaySaoPaulo()) {
  const weekday = weekdaySaoPaulo(dateString);
  return programs
    .filter((program) => program.status !== 'paused')
    .filter((program) => Array.isArray(program.weekdays) && program.weekdays.map(Number).includes(weekday))
    .filter((program) => /^([01]\d|2[0-3]):([0-5]\d)$/.test(String(program.time || '')))
    .sort((a, b) => String(a.time).localeCompare(String(b.time)));
}

function weeklyProgramPlanItems(programs = [], dateString = todaySaoPaulo()) {
  return activeWeeklyProgramsForDate(programs, dateString).map((program, index) => ({
    time: program.time,
    slotIndex: `program-${program.id || index}`,
    type: 'program',
    status: 'planned',
    title: program.title || program.name || 'Programa da rádio',
    caption: compactText(program.description || program.callToAction || 'Chamada recorrente da programação semanal.'),
    mode: program.mode === 'story-only' ? 'story' : 'feed + story',
    programId: program.id,
    host: program.host || '',
    imagePath: program.imagePath || '',
    imageUrl: program.imageUrl || '',
    feedImagePath: program.feedImagePath || program.imagePath || '',
    feedImageUrl: program.feedImageUrl || program.imageUrl || '',
    storyImagePath: program.storyImagePath || '',
    storyImageUrl: program.storyImageUrl || '',
    weekdays: program.weekdays || []
  }));
}

function mergeProgramItems(plan = [], programs = [], dateString = todaySaoPaulo()) {
  const programItems = weeklyProgramPlanItems(programs, dateString);
  if (!programItems.length) return plan;
  const byTime = new Map(programItems.map((item) => [item.time, item]));
  const merged = plan.map((item) => {
    if (item.type === 'manual') return item;
    return byTime.get(item.time) || item;
  });
  for (const item of programItems) {
    if (!merged.some((planItem) => planItem.time === item.time)) merged.push(item);
  }
  return merged.sort((a, b) => String(a.time).localeCompare(String(b.time)));
}

const PLAN_TOPICS = {
  cliente_x_ia_pratica: {
    area: 'a aplicação prática de IA', areaTitle: 'Aplicação prática de IA', areaIn: 'na aplicação prática de IA',
    pain: 'a equipe testa ferramentas, mas ainda não transforma uma rotina real em resultado'
  },
  cliente_x_codex: {
    area: 'o uso do Codex', areaTitle: 'Uso do Codex', areaIn: 'no uso do Codex',
    pain: 'tarefas de desenvolvimento e documentação ainda começam do zero'
  },
  cliente_x_agentes: {
    area: 'o uso de agentes de IA', areaTitle: 'Agentes de IA', areaIn: 'no uso de agentes de IA',
    pain: 'processos com várias etapas dependem de acompanhamento manual e perdem contexto'
  },
  cliente_x_automacao: {
    area: 'a automação empresarial', areaTitle: 'Automação empresarial', areaIn: 'na automação empresarial',
    pain: 'atendimento, vendas e operação repetem tarefas que poderiam virar um fluxo claro'
  },
  cliente_x_prompts: {
    area: 'a criação de prompts úteis', areaTitle: 'Prompts úteis', areaIn: 'na criação de prompts úteis',
    pain: 'pedidos genéricos produzem respostas genéricas e pouco aproveitáveis'
  },
  cliente_x_saas: {
    area: 'a criação de SaaS com IA', areaTitle: 'SaaS com IA', areaIn: 'na criação de SaaS com IA',
    pain: 'uma boa ideia não avança porque falta transformar problema, fluxo e oferta em produto'
  },
  juridico: {
    area: 'Advocacia',
    pain: 'lead chega pelo WhatsApp sem contexto, documento ou urgência clara'
  },
  servicos: {
    area: 'Serviços profissionais',
    pain: 'briefing, proposta e follow-up dependem demais da memória de quem vende'
  },
  clinicas: {
    area: 'Clínicas',
    pain: 'paciente chama, pergunta preço, some e volta sem histórico'
  },
  imobiliario: {
    area: 'Imobiliário',
    pain: 'interessado pergunta por imóvel, mas o atendimento demora e perde intenção de compra'
  },
  ecommerce: {
    area: 'E-commerce',
    pain: 'cliente pergunta sobre produto, prazo ou troca e a venda esfria antes do fechamento'
  },
  financeiro: {
    area: 'Financeiro',
    pain: 'conferência manual consome tempo todo mês'
  },
  estetica: {
    area: 'Estética e beleza',
    pain: 'cliente pergunta procedimento, preço e horário, mas a conversa não vira agenda'
  },
  restaurantes: {
    area: 'Restaurantes',
    pain: 'pedido, reserva e dúvida chegam misturados e a equipe perde tempo respondendo repetição'
  },
  comercial: {
    area: 'Comercial',
    pain: 'proposta demora para sair'
  },
  atendimento: {
    area: 'Atendimento',
    pain: 'cliente precisa repetir informação'
  },
  operacao: {
    area: 'Operação',
    pain: 'gargalo pequeno trava entrega importante'
  },
  diretoria: {
    area: 'Diretoria',
    pain: 'reunião discute número em vez de decisão'
  }
};

const DEFAULT_CLIENTE_X_ROTATION = [
  'cliente_x_ia_pratica', 'cliente_x_codex', 'cliente_x_agentes',
  'cliente_x_automacao', 'cliente_x_prompts', 'cliente_x_saas'
];

const PLAN_CREATIVE_ANGLES = [
  {
    title: (topic) => `O problema escondido ${topic.areaIn || `em ${topic.area}`}.`,
    caption: (topic) => `${topic.areaIn ? `O prejuízo ${topic.areaIn}` : `Em ${topic.area}, o prejuízo`} aparece quando ${topic.pain}. Antes da IA, mapeie entrada, resposta e conferência.`
  },
  {
    title: (topic) => `${topic.areaTitle || topic.area}: 3 pontos para arrumar antes da IA.`,
    caption: (topic) => `Checklist rápido: onde a demanda entra, quem confere a informação e qual resposta pode virar padrão.`
  },
  {
    title: (topic) => `O erro caro que aparece ${topic.areaIn || `em ${topic.area}`}.`,
    caption: (topic) => `Tratar rotina repetida como caso isolado custa tempo e contexto. O primeiro passo é transformar repetição em processo.`
  },
  {
    title: (topic) => `Um teste de 30 minutos para ${topic.area}.`,
    caption: (topic) => `Acompanhe uma demanda real do começo ao fim. Se você identificar que ${topic.pain}, encontrou um bom fluxo para automatizar.`
  },
  {
    title: (topic) => `${topic.areaTitle || topic.area} antes e depois de organizar o fluxo.`,
    caption: (topic) => `Antes cada pessoa resolve do seu jeito. Depois existe registro, padrão e acompanhamento para a IA trabalhar com contexto.`
  },
  {
    title: (topic) => `Bastidores: ${topic.areaTitle || topic.area}.`,
    caption: (topic) => `Cliente vê velocidade, mas o que sustenta isso é bastidor organizado: triagem, registro, resposta e acompanhamento.`
  }
];

function creativePlanAngle(dateString, slotIndex, sequence = 0) {
  return PLAN_CREATIVE_ANGLES[
    ((daysSinceEpoch(dateString) * 5) + (slotIndex * 3) + Math.floor(slotIndex / 6) + sequence) % PLAN_CREATIVE_ANGLES.length
  ];
}

function editorialDailyPlan(scheduleBrt = [], account = {}, packs = [], scheduledPosts = [], dateString = todaySaoPaulo()) {
  let rotation = Array.isArray(account.contentProfile?.topicRotation)
    ? account.contentProfile.topicRotation.map((item) => String(item || '').trim().toLowerCase()).filter(Boolean)
    : [];
  if (!rotation.length && account.account === 'cliente-x') rotation = DEFAULT_CLIENTE_X_ROTATION;
  if (!rotation.length) return dailyPlan(scheduleBrt, packs, scheduledPosts, dateString);

  const pendingManual = scheduledPosts.filter((post) => {
    if (post.status !== 'pending') return false;
    return brtDateAndTime(post.scheduledFor).date === dateString;
  });
  const profilePackCount = 54;
  const automaticSelectionCount = profilePackCount + packs.length;

  return scheduleBrt.map((time, slotIndex) => {
    const manual = pendingManual.find((post) => brtDateAndTime(post.scheduledFor).time === time);
    if (manual) {
      const manualPack = manual.pack || packs[manual.packIndex] || {};
      return {
        time,
        slotIndex,
        type: 'manual',
        status: 'pending',
        title: manual.title || manualPack.slides?.[0]?.title || `Pack ${manual.packIndex}`,
        caption: compactText(manualPack.caption || ''),
        mode: manual.mode === 'story-only' ? 'story' : 'feed + story',
        postId: manual.id,
        slides: manualPack.slides || []
      };
    }

    const topicId = rotation[pickDailyIndex(rotation, dateString, slotIndex)];
    const topic = PLAN_TOPICS[topicId] || { area: topicId || 'Conteúdo', pain: 'uma rotina importante ainda depende de esforço manual' };
    const packNumber = pickDailyIndex(Array.from({ length: automaticSelectionCount || 1 }), dateString, slotIndex);
    const profileRotationStart = pickDailyIndex(Array.from({ length: profilePackCount }), dateString, slotIndex);
    const sequence = packNumber < profilePackCount
      ? (profileRotationStart + packNumber) % profilePackCount
      : 0;
    const angle = creativePlanAngle(dateString, slotIndex, sequence);
    return {
      time,
      slotIndex,
      type: 'automatic',
      status: 'planned',
      title: angle.title(topic),
      caption: compactText(angle.caption(topic)),
      mode: 'feed + story',
      packIndex: `profile-${packNumber}`
    };
  });
}

function dailyPlan(scheduleBrt = [], packs = [], scheduledPosts = [], dateString = todaySaoPaulo()) {
  const pendingManual = scheduledPosts.filter((post) => {
    if (post.status !== 'pending') return false;
    return brtDateAndTime(post.scheduledFor).date === dateString;
  });

  return scheduleBrt.map((time, slotIndex) => {
    const manual = pendingManual.find((post) => brtDateAndTime(post.scheduledFor).time === time);
    if (manual) {
      const manualPack = manual.pack || packs[manual.packIndex] || {};
      return {
        time,
        slotIndex,
        type: 'manual',
        status: 'pending',
        title: manual.title || manualPack.slides?.[0]?.title || `Pack ${manual.packIndex}`,
        caption: compactText(manualPack.caption || ''),
        mode: manual.mode === 'story-only' ? 'story' : 'feed + story',
        postId: manual.id,
        slides: manualPack.slides || []
      };
    }

    const packIndex = pickDailyIndex(packs, dateString, slotIndex);
    const pack = packIndex >= 0 ? packs[packIndex] : {};
    return {
      time,
      slotIndex,
      type: 'automatic',
      status: 'planned',
      title: pack.slides?.[0]?.title || 'Conteúdo automático pelo perfil da conta',
      caption: compactText(pack.caption || ''),
      mode: 'feed + story',
      packIndex,
      slides: pack.slides || []
    };
  });
}

function radarConfigForAccount(account = {}) {
  const saved = account.contentProfile?.radar || {};
  const sources = normalizeEditorialSources(saved.sources);
  const keywords = Array.isArray(saved.keywords)
    ? saved.keywords.map((item) => String(item || '').trim()).filter(Boolean).slice(0, 30)
    : [];
  const excludeKeywords = Array.isArray(saved.excludeKeywords)
    ? saved.excludeKeywords.map((item) => String(item || '').trim()).filter(Boolean).slice(0, 30)
    : [];
  return {
    enabled: typeof saved.enabled === 'boolean' ? saved.enabled : account.account === 'cliente-x',
    maxAgeDays: Math.max(1, Math.min(90, Number(saved.maxAgeDays) || (account.account === 'cliente-x' ? 30 : 60))),
    keywords,
    excludeKeywords,
    sources: sources.length ? sources : (account.account === 'cliente-x' ? EDITORIAL_SOURCES : [])
  };
}

async function publisherDailyPlan(accountKey = 'cliente-x', dateString = todaySaoPaulo(), account = null, history = []) {
  if (educationEnabled(account)) return educationPreview(account, dateString, history);
  const radar = radarConfigForAccount(account || {});
  if (account && radar.enabled && radar.sources.length) {
    const news = await researchFreshEditorialPacks({
      maxAgeDays: radar.maxAgeDays,
      limit: radar.maxAgeDays >= 30 ? 40 : 13,
      timeoutMs: 7000,
      sources: radar.sources,
      keywords: radar.keywords,
      excludeKeywords: radar.excludeKeywords,
      niche: account.contentProfile?.niche || '',
      offer: account.contentProfile?.offer || ''
    });
    if (news.packs.length) {
      return (account.scheduleUtc || []).map((cron, slotIndex) => {
        const packIndex = pickDailyIndex(news.packs, dateString, slotIndex);
        const pack = news.packs[packIndex] || {};
        return {
          time: cronToBrtTime(cron),
          slotIndex,
          type: 'automatic',
          status: 'planned',
          title: pack.slides?.[0]?.title || `Notícia recente para ${account.contentProfile?.niche || 'sua área'}`,
          caption: compactText(pack.caption || ''),
          mode: plannedModeForSlot(account, slotIndex),
          packIndex: `news-${packIndex}`,
          slides: pack.slides || [],
          sourceUrl: pack.research?.sourceUrl || '',
          source: pack.research?.source || ''
        };
      });
    }
  }
  const result = spawnSync(process.execPath, [
    'automation/instagram-template/scripts/publish-carousel.mjs',
    '--account',
    accountKey,
    '--plan-day',
    '--plan-date',
    dateString
  ], {
    cwd: ROOT,
    encoding: 'utf8',
    env: {
      ...process.env,
      INSTAGRAM_TEMPLATE_DISABLE_ENGAGEMENT_AI: process.env.INSTAGRAM_TEMPLATE_DISABLE_ENGAGEMENT_AI || ''
    },
    timeout: 20_000
  });
  if (result.status !== 0) {
    const message = result.stderr || result.stdout || `exit ${result.status}`;
    throw new Error(`Nao consegui calcular plano real do publicador: ${message.trim()}`);
  }
  const payload = JSON.parse(result.stdout);
  return Array.isArray(payload.dailyPlan) ? payload.dailyPlan : [];
}

export function synchronizeDailyPlan(plan = [], publishedSlots = [], publicationHistory = {}, accountKey = 'cliente-x', dateString = todaySaoPaulo()) {
  const slots = (Array.isArray(publishedSlots) ? publishedSlots : [])
    .filter((item) => item.account === accountKey && item.date === dateString && item.status === 'published')
    .sort((left, right) => Number(left.slotIndex) - Number(right.slotIndex));
  const history = Array.isArray(publicationHistory?.[accountKey])
    ? publicationHistory[accountKey]
    : (Array.isArray(publicationHistory?.entries) ? publicationHistory.entries : []);
  const datedHistory = history
    .filter((entry) => entry.selectionMode !== 'manual')
    .filter((entry) => {
      if (entry.slotDate) return entry.slotDate === dateString;
      return brtDateAndTime(entry.publishedAt).date === dateString;
    });
  const usedPublications = new Set();
  const publicationKey = (entry = {}, fallback = '') => String(entry.mediaId || entry.storyMediaId || entry.permalink || fallback);

  const publicationForSlot = (slot) => {
    const exact = datedHistory.find((entry) => (
      entry.slotDate === dateString &&
      Number(entry.slotIndex) === Number(slot.slotIndex) &&
      !usedPublications.has(publicationKey(entry))
    ));
    if (exact) {
      usedPublications.add(publicationKey(exact));
      return exact;
    }

    const publishedAt = Date.parse(slot.publishedAt || '');
    const available = datedHistory
      .map((entry, index) => ({ entry, key: publicationKey(entry, `history-${index}`) }))
      .filter(({ key }) => !usedPublications.has(key))
      .sort((left, right) => Math.abs(Date.parse(left.entry.publishedAt || '') - publishedAt) - Math.abs(Date.parse(right.entry.publishedAt || '') - publishedAt));
    const selected = available[0];
    if (selected) usedPublications.add(selected.key);
    return selected?.entry || null;
  };

  return plan.map((item) => {
    if (item.type !== 'automatic') return item;
    if (item.educationKind === 'transition') return { ...item, status: 'transition', time: '—', title: 'Transição de agenda: o ciclo educativo começa em 13/09 às 16h', caption: 'As publicações já realizadas hoje continuam no histórico. Os horários antigos não serão recuperados.', slides: [], packIndex: null };
    const slot = slots.find((entry) => Number(entry.slotIndex) === Number(item.slotIndex));
    if (!slot) {
      if (item.educationKind) return { ...item, status: 'awaiting-selection', caption: `${item.caption || ''}\nPrévia educativa; a seleção final respeita o histórico no disparo.` };
      return {
        ...item,
        status: 'awaiting-selection',
        title: 'Pauta será escolhida pelo Radar no momento da publicação',
        caption: 'Sem anexo definitivo até o disparo automático. Depois de publicado, este cartão exibirá o conteúdo real.',
        slides: [], sourceUrl: '', source: '', packIndex: null
      };
    }
    const publication = publicationForSlot(slot);
    return {
      ...item,
      status: 'published',
      title: publication?.coverTitle || 'Publicado automaticamente',
      caption: publication?.caption || 'Publicação confirmada no histórico da automação.',
      slides: [], packIndex: null,
      publishedAt: slot.publishedAt,
      workflowRun: slot.workflowRun,
      permalink: publication?.permalink || '',
      mediaId: publication?.mediaId || '',
      storyMediaId: publication?.storyMediaId || ''
    };
  });
}

export function maskSecret(value = '') {
  return value ? 'Configurado · valor protegido' : '';
}

function secretStatuses(accounts = readJson(ACCOUNTS_PATH)) {
  const keys = [...new Set([
    ...SECRET_KEYS,
    ...accountSecretKeys(accounts)
  ].filter(Boolean))];

  return keys.map((key) => {
    const value = process.env[key] || '';
    return {
      key,
      configured: Boolean(value),
      masked: maskSecret(value),
      length: undefined
    };
  });
}

function vercelTokenFromEnv() {
  return process.env.VERCEL_TOKEN || process.env.VERCEL_ACCESS_TOKEN || '';
}

function userError(message, statusCode = 400) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

function vercelApiPath(path) {
  const url = new URL(`https://api.vercel.com${path}`);
  if (VERCEL_TEAM_ID) url.searchParams.set('teamId', VERCEL_TEAM_ID);
  return url;
}

async function vercelFetch(path, options = {}, token = vercelTokenFromEnv()) {
  if (!token) throw userError('Configure VERCEL_TOKEN para salvar variaveis pelo painel.');
  const response = await fetch(vercelApiPath(path), {
    ...options,
    headers: {
      authorization: `Bearer ${token}`,
      'content-type': 'application/json',
      ...(options.headers || {})
    }
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw userError(payload.error?.message || payload.message || `Vercel HTTP ${response.status}`, response.status);
  }
  return payload;
}

async function validateAccessValue(key, value, companion = {}) {
  const text = String(value || '').trim();
  if (!isEditableSecretKey(key)) throw userError('Variavel nao permitida.');
  if (!text) throw userError('Cole um valor antes de validar.');

  if (key === 'ADMIN_EMAIL') {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text)) throw userError('Email invalido.');
    return { ok: true, message: 'Email admin valido.' };
  }

  if (key === 'ADMIN_PASSWORD') {
    if (text.length < 8) throw userError('Senha precisa ter pelo menos 8 caracteres.');
    return { ok: true, message: 'Senha admin com tamanho valido.' };
  }

  if (key === 'ADMIN_SESSION_SECRET') {
    if (text.length < 32) throw userError('ADMIN_SESSION_SECRET precisa ter pelo menos 32 caracteres.');
    return { ok: true, message: 'Chave de sessao com tamanho valido.' };
  }

  if (key === 'THREADS_APP_ID') {
    if (!/^\d{6,30}$/.test(text)) throw userError('THREADS_APP_ID deve ser o ID numerico do aplicativo Meta.');
    return { ok: true, message: 'Formato do App ID do Threads valido.' };
  }

  if (key === 'THREADS_APP_SECRET') {
    if (text.length < 16) throw userError('THREADS_APP_SECRET parece incompleto.');
    return { ok: true, message: 'Formato do App Secret do Threads valido.' };
  }

  if (key.endsWith('_THREADS_ACCESS_TOKEN') || key.endsWith('_THREADS_USER_ID')) {
    const prefix = key.replace(/_THREADS_(?:ACCESS_TOKEN|USER_ID)$/, '');
    const token = key.endsWith('_THREADS_ACCESS_TOKEN') ? text : String(companion.threadsAccessToken || process.env[`${prefix}_THREADS_ACCESS_TOKEN`] || '').trim();
    const userId = key.endsWith('_THREADS_USER_ID') ? text : String(companion.threadsUserId || process.env[`${prefix}_THREADS_USER_ID`] || 'me').trim();
    if (!token) return { ok: true, message: `${key} preenchido. Conecte a conta para validar o token.` };
    const response = await fetch(`https://graph.threads.net/v1.0/${encodeURIComponent(userId || 'me')}?fields=id,username&access_token=${encodeURIComponent(token)}`);
    const payload = await response.json().catch(() => ({}));
    if (!response.ok || payload.error) throw userError(payload.error?.message || `Threads recusou os dados: HTTP ${response.status}.`, response.status);
    return { ok: true, message: `Threads validado: @${payload.username || payload.id}.` };
  }

  if (key === 'GITHUB_TOKEN') {
    const response = await fetch(`https://api.github.com/repos/${OWNER}/${REPO}/actions/workflows/instagram-feed-cliente-x.yml`, {
      headers: {
        accept: 'application/vnd.github+json',
        authorization: `Bearer ${text}`,
        'x-github-api-version': '2022-11-28'
      }
    });
    if (!response.ok) throw userError(`GitHub recusou o token: HTTP ${response.status}.`, response.status);
    const workflow = await response.json();
    return { ok: true, message: `GitHub validado: workflow ${workflow.name || 'instagram-feed-cliente-x.yml'} acessivel.` };
  }

  if (key === 'STRIPE_SECRET_KEY') {
    if (!/^sk_(?:test|live)_/.test(text)) throw userError('A chave secreta Stripe deve iniciar com sk_test_ ou sk_live_.');
    try {
      await new Stripe(text).balance.retrieve();
    } catch (error) {
      throw userError(`Stripe recusou a chave secreta: ${error?.message || 'credencial invalida'}`, 400);
    }
    return { ok: true, message: `Stripe validada em modo ${text.startsWith('sk_live_') ? 'real' : 'teste'}.` };
  }

  if (key === 'STRIPE_WEBHOOK_SECRET') {
    if (!/^whsec_[A-Za-z0-9]+$/.test(text) || text.length < 20) throw userError('Webhook secret invalido. Use o valor whsec_ exibido pela Stripe.');
    return { ok: true, message: 'Formato do webhook secret valido. A assinatura final sera conferida no primeiro evento.' };
  }

  if (key.startsWith('STRIPE_PRICE_')) {
    if (!/^price_[A-Za-z0-9]+$/.test(text)) throw userError('ID de preco invalido. Use um identificador price_ da Stripe.');
    const secretKey = String(companion.stripeSecretKey || process.env.STRIPE_SECRET_KEY || '').trim();
    if (!secretKey) return { ok: true, message: 'Formato do Price ID valido. Salve a chave secreta para validar o preco na Stripe.' };
    try {
      const price = await new Stripe(secretKey).prices.retrieve(text);
      if (!price.active) throw userError('Esse preco esta inativo na Stripe.');
      if (price.type !== 'recurring') throw userError('Esse preco nao e recorrente. Crie um preco mensal ou anual.');
      return { ok: true, message: `Preco recorrente validado: ${price.nickname || price.id} · ${price.currency.toUpperCase()}.` };
    } catch (error) {
      if (error?.statusCode) throw error;
      throw userError(`Stripe recusou o Price ID: ${error?.message || 'preco invalido'}`, 400);
    }
  }

  const envRole = accountEnvRole(key);

  if (envRole.role === 'instagram-messaging-token') {
    if (!/^IG[A-Za-z0-9_-]{40,}$/.test(text)) throw userError('Token do Instagram Login parece incompleto.');
    return { ok: true, message: 'Token de mensagens do Instagram com formato valido.' };
  }

  if (envRole.role === 'instagram-token' || envRole.role === 'instagram-user-id') {
    const token = envRole.role === 'instagram-token'
      ? text
      : String(companion.accessToken || (envRole.account ? process.env[envRole.account.accessTokenEnv] : '') || '').trim();
    const userId = envRole.role === 'instagram-user-id'
      ? text
      : String(companion.userId || (envRole.account ? process.env[envRole.account.userIdEnv] : '') || '').trim();
    if (!token || !userId) {
      return { ok: true, message: `${key} preenchido. Validação completa da Meta precisa de token e user ID configurados.` };
    }
    const response = await fetch(`https://graph.facebook.com/v22.0/${encodeURIComponent(userId)}?fields=username&access_token=${encodeURIComponent(token)}`);
    const payload = await response.json().catch(() => ({}));
    if (!response.ok || payload.error) {
      throw userError(payload.error?.message || `Meta recusou os dados: HTTP ${response.status}.`, response.status);
    }
    return { ok: true, message: `Meta/Instagram validado: ${payload.username || userId}.` };
  }

  if (envRole.role === 'imgbb-key') {
    const body = new URLSearchParams({
      key: text,
      expiration: '60',
      image: 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/p9sAAAAASUVORK5CYII='
    });
    const response = await fetch('https://api.imgbb.com/1/upload', {
      method: 'POST',
      body
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok || !payload.success) {
      throw userError(payload.error?.message || `ImgBB recusou a chave: HTTP ${response.status}.`, response.status);
    }
    return { ok: true, message: 'ImgBB validado com upload temporario.' };
  }

  if (key === 'VERCEL_TOKEN') {
    await vercelFetch(`/v9/projects/${encodeURIComponent(VERCEL_PROJECT_ID)}`, {}, text);
    return { ok: true, message: `Vercel validado no projeto ${VERCEL_PROJECT_NAME}.` };
  }

  return { ok: true, message: `${key} recebeu um valor preenchido.` };
}

async function saveVercelEnv(key, value) {
  if (!isEditableSecretKey(key)) throw userError('Variavel nao permitida.');
  const text = String(value || '').trim();
  if (!text) throw userError('Cole um valor antes de salvar.');
  const token = key === 'VERCEL_TOKEN' ? text : vercelTokenFromEnv();
  const projectPath = `/v9/projects/${encodeURIComponent(VERCEL_PROJECT_ID)}`;
  const existingPayload = await vercelFetch(`${projectPath}/env`, {}, token);
  const existing = (existingPayload.envs || []).filter((env) => {
    const target = Array.isArray(env.target) ? env.target : [env.target].filter(Boolean);
    return env.key === key && target.includes('production');
  });

  for (const env of existing) {
    await vercelFetch(`${projectPath}/env/${encodeURIComponent(env.id)}`, { method: 'DELETE' }, token);
  }

  await vercelFetch(`/v10/projects/${encodeURIComponent(VERCEL_PROJECT_ID)}/env`, {
    method: 'POST',
    body: JSON.stringify({
      key,
      value: text,
      target: ['production'],
      type: 'encrypted'
    })
  }, token);

  return {
    ok: true,
    message: `${key} salvo no Vercel Production. Faça um novo deploy para a aplicação usar o valor atualizado.`
  };
}

function parseAdminUsersJson() {
  try {
    const users = JSON.parse(process.env.ADMIN_USERS_JSON || '[]');
    return Array.isArray(users) ? users : [];
  } catch {
    return [];
  }
}

function publicPanelUsers(users = []) {
  return users.map((user) => ({
    email: user.email,
    role: user.role || 'user',
    accounts: Array.isArray(user.accounts) ? user.accounts : [],
    disabled: Boolean(user.disabled)
  }));
}

async function createPanelUser(body = {}, availableAccounts = []) {
  const email = String(body.email || '').trim().toLowerCase();
  const password = String(body.password || '');
  const accounts = Array.isArray(body.accounts)
    ? body.accounts.map((item) => normalizeAccountKey(item))
    : [];
  const availableKeys = new Set(availableAccounts.map((account) => account.account));

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw userError('Email do usuario invalido.');
  if (password.length < 8) throw userError('Senha do usuario precisa ter pelo menos 8 caracteres.');
  if (accounts.some((account) => !availableKeys.has(account))) throw userError('Uma das contas selecionadas nao existe.');
  if (email === String(process.env.ADMIN_EMAIL || '').toLowerCase()) throw userError('Esse email ja e o admin principal.');

  const users = parseAdminUsersJson().filter((user) => String(user.email || '').toLowerCase() !== email);
  users.push({
    email,
    password,
    role: 'user',
    accounts,
    disabled: false
  });

  const saved = await saveVercelEnv('ADMIN_USERS_JSON', JSON.stringify(users));
  return {
    ok: true,
    users: publicPanelUsers(users),
    message: accounts.length
      ? `${email} salvo em ADMIN_USERS_JSON. Faça redeploy para esse login entrar em vigor.`
      : `${email} salvo sem conta vinculada. Faça redeploy; ele poderá entrar e criar a empresa dele do zero.`,
    saved
  };
}

async function updatePanelUser(body = {}, availableAccounts = []) {
  const email = String(body.email || '').trim().toLowerCase();
  const action = String(body.userAction || 'update').trim().toLowerCase();
  const adminEmail = String(process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  const users = parseAdminUsersJson();
  const index = users.findIndex((user) => String(user.email || '').trim().toLowerCase() === email);

  if (!email) throw userError('Informe o usuário para alterar.');
  if (email === adminEmail) throw userError('O admin principal não pode ser alterado por aqui.');
  if (index === -1) throw userError('Usuário não encontrado.', 404);

  if (action === 'delete') {
    users.splice(index, 1);
    const saved = await saveVercelEnv('ADMIN_USERS_JSON', JSON.stringify(users));
    return {
      ok: true,
      users: publicPanelUsers(users),
      message: `${email} excluído. Faça Redeploy Vercel para bloquear esse login em produção.`,
      saved
    };
  }

  if (action === 'freeze' || action === 'activate') {
    users[index].disabled = action === 'freeze';
    const saved = await saveVercelEnv('ADMIN_USERS_JSON', JSON.stringify(users));
    return {
      ok: true,
      users: publicPanelUsers(users),
      message: action === 'freeze'
        ? `${email} congelado. Faça Redeploy Vercel para bloquear esse login em produção.`
        : `${email} ativado. Faça Redeploy Vercel para liberar esse login em produção.`,
      saved
    };
  }

  if (action !== 'update') throw userError('Ação de usuário inválida.');

  const newEmail = String(body.newEmail || email).trim().toLowerCase();
  const password = String(body.password || '');
  const accounts = Array.isArray(body.accounts)
    ? body.accounts.map((item) => normalizeAccountKey(item))
    : [];
  const availableKeys = new Set(availableAccounts.map((account) => account.account));

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(newEmail)) throw userError('Email do usuário inválido.');
  if (newEmail === adminEmail) throw userError('Esse email já é o admin principal.');
  if (password && password.length < 8) throw userError('Senha do usuário precisa ter pelo menos 8 caracteres.');
  if (accounts.some((account) => !availableKeys.has(account))) throw userError('Uma das contas selecionadas não existe.');
  if (users.some((user, userIndex) => userIndex !== index && String(user.email || '').trim().toLowerCase() === newEmail)) {
    throw userError('Já existe outro usuário com esse email.');
  }

  users[index] = {
    ...users[index],
    email: newEmail,
    role: 'user',
    accounts,
    disabled: Boolean(body.disabled)
  };
  if (password) users[index].password = password;

  const saved = await saveVercelEnv('ADMIN_USERS_JSON', JSON.stringify(users));
  return {
    ok: true,
    users: publicPanelUsers(users),
    message: `${newEmail} atualizado. Faça Redeploy Vercel para aplicar no login em produção.`,
    saved
  };
}

async function redeployVercelProduction() {
  const deployments = await vercelFetch('/v6/deployments?limit=1&target=production');
  const latest = deployments.deployments?.find((deployment) => deployment.target === 'production') ||
    deployments.deployments?.[0];
  if (!latest?.uid) throw userError('Nao encontrei deployment de producao para redeploy.');

  const deployment = await vercelFetch('/v13/deployments', {
    method: 'POST',
    body: JSON.stringify({
      name: VERCEL_PROJECT_NAME,
      target: 'production',
      deploymentId: latest.uid
    })
  });

  return {
    ok: true,
    deploymentId: deployment.id || deployment.uid,
    url: deployment.url ? `https://${deployment.url}` : null,
    inspectorUrl: deployment.inspectorUrl || null,
    readyState: deployment.readyState || deployment.status || 'QUEUED',
    message: 'Redeploy iniciado na Vercel. Aguarde alguns minutos e atualize o painel.'
  };
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 6_000_000) {
        req.destroy();
        reject(userError('Arquivo muito grande. Use PDF/TXT de ate 4 MB.', 413));
      }
    });
    req.on('end', () => {
      try {
        resolve({ raw, body: raw ? JSON.parse(raw) : {} });
      } catch (error) {
        reject(error);
      }
    });
    req.on('error', reject);
  });
}

function stripeClient() {
  if (!process.env.STRIPE_SECRET_KEY) throw userError('Configure STRIPE_SECRET_KEY na Vercel.', 503);
  return new Stripe(process.env.STRIPE_SECRET_KEY);
}

function stripePriceForPlan(plan = 'starter') {
  const key = {
    starter: 'STRIPE_PRICE_STARTER',
    professional: 'STRIPE_PRICE_PROFESSIONAL',
    agency: 'STRIPE_PRICE_AGENCY'
  }[plan] || 'STRIPE_PRICE_STARTER';
  const price = process.env[key];
  if (!price) throw userError(`Configure ${key} na Vercel antes de gerar a cobrança.`, 503);
  return price;
}

function requestOrigin(req) {
  const configured = process.env.PUBLIC_APP_URL || process.env.APP_URL;
  if (configured) return configured.replace(/\/$/, '');
  const protocol = String(req.headers['x-forwarded-proto'] || 'https').split(',')[0].trim();
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || 'cliente-x-instagram.vercel.app').split(',')[0].trim();
  return `${protocol}://${host}`;
}

async function createStripeCheckout(body, session, req) {
  if (!isOwner(session)) throw userError('Somente o administrador principal pode gerar cobrancas.', 403);
  const accountKey = normalizeAccountKey(body.account);
  const accountsFile = await readGithubConfig(ACCOUNTS_FILE_PATH);
  const account = accountsFile.data.find((item) => item.account === accountKey);
  if (!account) throw userError(`Conta ${accountKey} nao encontrada.`, 404);
  const client = account.clientProfile || {};
  if (!client.email) throw userError('Cadastre o email do cliente antes de gerar a cobranca.');
  const plan = ['starter', 'professional', 'agency'].includes(body.plan) ? body.plan : (client.plan || 'starter');
  const origin = requestOrigin(req);
  const sessionCheckout = await stripeClient().checkout.sessions.create({
    mode: 'subscription',
    line_items: [{ price: stripePriceForPlan(plan), quantity: 1 }],
    customer: client.stripeCustomerId || undefined,
    customer_email: client.stripeCustomerId ? undefined : client.email,
    client_reference_id: accountKey,
    metadata: { account: accountKey, plan },
    subscription_data: { metadata: { account: accountKey, plan } },
    success_url: `${origin}/?billing=success&session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${origin}/?billing=cancelled`
  });
  return { ok: true, checkoutUrl: sessionCheckout.url, checkoutSessionId: sessionCheckout.id, account: accountKey, plan };
}

function stripeEventIdentity(event) {
  const object = event.data?.object || {};
  const customerId = typeof object.customer === 'string' ? object.customer : object.customer?.id;
  const metadata = object.metadata || object.subscription_details?.metadata || object.parent?.subscription_details?.metadata || {};
  return {
    object,
    customerId,
    accountKey: metadata.account || object.client_reference_id || '',
    subscriptionId: typeof object.subscription === 'string' ? object.subscription : object.id?.startsWith?.('sub_') ? object.id : null
  };
}

function billingStatusForEvent(event) {
  const object = event.data?.object || {};
  if (event.type === 'checkout.session.completed') return object.payment_status === 'paid' || object.payment_status === 'no_payment_required' ? 'active' : 'incomplete';
  if (event.type === 'invoice.paid') return 'active';
  if (event.type === 'invoice.payment_failed') return 'past_due';
  if (event.type.startsWith('customer.subscription.')) return object.status || (event.type.endsWith('.deleted') ? 'canceled' : 'incomplete');
  return null;
}

async function processStripeWebhook(event) {
  const billingStatus = billingStatusForEvent(event);
  if (!billingStatus) return { ignored: true };
  const identity = stripeEventIdentity(event);
  const accountsFile = await readGithubConfig(ACCOUNTS_FILE_PATH);
  const index = accountsFile.data.findIndex((item) => item.account === identity.accountKey
    || item.clientProfile?.stripeCustomerId === identity.customerId
    || item.clientProfile?.stripeSubscriptionId === identity.subscriptionId);
  if (index === -1) return { ignored: true, reason: 'account-not-found' };

  const account = accountsFile.data[index];
  const client = account.clientProfile || {};
  const billing = client.billing || {};
  const processedEvents = Array.isArray(billing.processedEvents) ? billing.processedEvents : [];
  if (processedEvents.includes(event.id)) return { duplicate: true, account: account.account };
  if (Number(billing.updatedAtEpoch || 0) > Number(event.created || 0)) return { stale: true, account: account.account };

  const enabled = ['active', 'trialing'].includes(billingStatus);
  account.clientProfile = {
    ...client,
    status: enabled ? 'active' : 'paused',
    stripeCustomerId: identity.customerId || client.stripeCustomerId || null,
    stripeSubscriptionId: identity.subscriptionId || client.stripeSubscriptionId || null,
    billing: {
      ...billing,
      status: billingStatus,
      lastEventType: event.type,
      lastEventId: event.id,
      updatedAt: new Date(Number(event.created || Math.floor(Date.now() / 1000)) * 1000).toISOString(),
      updatedAtEpoch: Number(event.created || Math.floor(Date.now() / 1000)),
      processedEvents: [...processedEvents, event.id].slice(-20)
    }
  };
  await writeGithubConfig(ACCOUNTS_FILE_PATH, accountsFile.data, accountsFile.sha, `Sync Stripe billing ${account.account}`);
  return { ok: true, account: account.account, billingStatus, clientStatus: account.clientProfile.status };
}

async function handleStripeWebhook(raw, signature) {
  if (!process.env.STRIPE_WEBHOOK_SECRET) throw userError('Configure STRIPE_WEBHOOK_SECRET na Vercel.', 503);
  let event;
  try {
    event = stripeClient().webhooks.constructEvent(raw, signature, process.env.STRIPE_WEBHOOK_SECRET);
  } catch {
    throw userError('Assinatura do webhook Stripe invalida.', 400);
  }
  return processStripeWebhook(event);
}

function githubToken() {
  const token = process.env.GITHUB_TOKEN || process.env.GITHUB_PAT;
  if (!token) throw userError('GITHUB_TOKEN ausente na Vercel.');
  return token;
}

async function githubJson(path, options = {}) {
  const response = await fetch(`https://api.github.com/repos/${OWNER}/${REPO}/${path}`, {
    ...options,
    headers: {
      accept: 'application/vnd.github+json',
      authorization: `Bearer ${githubToken()}`,
      'content-type': 'application/json',
      'x-github-api-version': '2022-11-28',
      ...(options.headers || {})
    }
  });
  const text = await response.text();
  const payload = text ? JSON.parse(text) : {};
  if (!response.ok) throw userError(`GitHub HTTP ${response.status}: ${payload.message || text}`, response.status);
  return payload;
}

async function readGithubConfig(filePath, ref = 'main') {
  const file = await githubJson(`contents/${filePath}?ref=${encodeURIComponent(ref)}`);
  return {
    sha: file.sha,
    data: JSON.parse(Buffer.from(file.content, 'base64').toString('utf8').replace(/^\uFEFF/, ''))
  };
}

async function writeGithubConfig(filePath, data, sha, message) {
  return githubJson(`contents/${filePath}`, {
    method: 'PUT',
    body: JSON.stringify({
      message,
      branch: 'main',
      sha,
      content: Buffer.from(`${JSON.stringify(data, null, 2)}\n`, 'utf8').toString('base64')
    })
  });
}

async function writeGithubFile(filePath, base64Content, message) {
  let sha = null;
  try {
    const existing = await githubJson(`contents/${filePath}?ref=main`);
    sha = existing.sha;
  } catch (error) {
    if (error.statusCode !== 404) throw error;
  }
  await githubJson(`contents/${filePath}`, {
    method: 'PUT',
    body: JSON.stringify({
      message,
      branch: 'main',
      ...(sha ? { sha } : {}),
      content: base64Content
    })
  });
}

async function forceInstagramWatchdog(session) {
  if (!isOwner(session)) throw userError('Apenas o admin principal pode forcar o vigia.', 403);
  const now = new Date().toISOString();
  const errorsFile = await readGithubConfig(WATCHDOG_ERRORS_FILE_PATH);
  const openError = [...(Array.isArray(errorsFile.data) ? errorsFile.data : [])]
    .reverse()
    .find((item) => item.status === 'open' && (!item.account || item.account === 'cliente-x'));

  if(openError?.stage === 'content-selection') {
    try {
      const [reserve,budget]=await Promise.all([
        readGithubConfig('automation/instagram-template/config/authorial-reserve.json'),
        readGithubConfig('automation/instagram-template/config/editorial-api-validation.json')
      ]);
      const waiting=watchdogQuotaWait(openError,reserve.data,budget.data);
      if(waiting)return waiting;
    } catch { /* Preserve ordinary recovery when quota diagnostics are unavailable. */ }
  }

  let previousRequest = null;
  try {
    previousRequest = await readGithubConfig(WATCHDOG_RECOVERY_REQUEST_FILE_PATH);
  } catch (error) {
    if (error.statusCode !== 404) throw error;
  }
  const previousAt = Date.parse(previousRequest?.data?.requestedAt || '');
  if (previousRequest?.data?.errorKey === openError?.key && Number.isFinite(previousAt) && Date.now() - previousAt < 3 * 60 * 1000) {
    return {
      ok: true,
      duplicate: true,
      message: 'A correcao deste erro ja esta em andamento. Nenhum disparo duplicado foi criado.',
      forcedAt: previousRequest.data.requestedAt,
      runMode: previousRequest.data.runMode || 'watchdog'
    };
  }

  if (openError && /nenhuma pauta oficial dos ultimos 30 dias/i.test(String(openError.error || ''))) {
    const slotIndex = Number.isInteger(Number(openError.slotIndex)) ? String(openError.slotIndex) : '0';
    const account = readJson(ACCOUNTS_PATH).find((item) => item.account === 'cliente-x');
    const reelSlots = Array.isArray(account?.reelScheduleSlots) ? account.reelScheduleSlots.map(Number) : [];
    const publishMode = reelSlots.includes(Number(slotIndex)) ? 'reel-and-story' : 'feed-and-story';
    await githubJson('actions/workflows/instagram-feed-cliente-x.yml/dispatches', {
      method: 'POST',
      body: JSON.stringify({
        ref: 'main',
        inputs: { account: 'cliente-x', dry_run: 'false', slot_index: slotIndex, publish_mode: publishMode, scheduled_only: 'false', pack_json: '' }
      })
    });
    const request = { requestedAt: now, errorKey: openError.key, slotIndex: Number(slotIndex), runMode: publishMode };
    await writeGithubConfig(WATCHDOG_RECOVERY_REQUEST_FILE_PATH, request, previousRequest?.sha || undefined, `Record watchdog recovery ${now}`);
    return {
      ok: true,
      message: 'Correcao editorial acionada. O publicador escolhera uma pauta realmente inedita pelo historico antes de publicar.',
      forcedAt: now,
      runMode: publishMode
    };
  }

  let triggerMode = 'workflow_dispatch';
  try {
    await githubJson('actions/workflows/instagram-watchdog-backup.yml/dispatches', {
      method: 'POST',
      body: JSON.stringify({ ref: 'main' })
    });
  } catch (error) {
    // Keep the established push trigger as a safety net for older PATs that
    // can update repository contents but cannot dispatch Actions directly.
    const content = [
      `force=${now}`,
      'reason=dashboard-watchdog-force-fallback',
      'target=instagram-feed-cliente-x'
    ].join('\n');
    await writeGithubFile(
      FORCE_WATCHDOG_FILE_PATH,
      Buffer.from(`${content}\n`, 'utf8').toString('base64'),
      `Force Instagram watchdog ${now}`
    );
    triggerMode = 'push_fallback';
  }
  return {
    ok: true,
    message: triggerMode === 'workflow_dispatch'
      ? 'Vigia acionado diretamente. A execução já foi enviada ao GitHub Actions.'
      : 'Vigia acionado pelo disparo de segurança. A execução já foi enviada ao GitHub Actions.',
    forcedAt: now,
    triggerMode,
    runUrl: `https://github.com/${OWNER}/${REPO}/actions/workflows/instagram-watchdog-backup.yml`
  };
}

function normalizeBrandSummary(value = {}) {
  return {
    description: String(value.description || '').trim(),
    positioning: String(value.positioning || '').trim(),
    differentiator: String(value.differentiator || '').trim()
  };
}

function normalizeColor(value, fallback) {
  const color = String(value || '').trim();
  return /^#[0-9a-f]{6}$/i.test(color) ? color.toLowerCase() : fallback;
}

function normalizeBrandPalette(value = {}) {
  return {
    primary: normalizeColor(value.primary, '#17211c'),
    secondary: normalizeColor(value.secondary, '#0e7c5a'),
    background: normalizeColor(value.background, '#f4f7f5')
  };
}

function safeUploadName(name = 'documento') {
  return String(name || 'documento')
    .replace(/\.[^.]+$/, '')
    .replace(/[^a-z0-9._-]/gi, '-')
    .slice(0, 80) || 'documento';
}

function decodeBrandDocument(body = {}) {
  const mimeType = String(body.mimeType || '').toLowerCase();
  const match = String(body.dataUrl || '').match(/^data:(application\/pdf|text\/plain);base64,([A-Za-z0-9+/=]+)$/);
  if (!match) throw userError('Envie um arquivo PDF ou TXT valido.');
  if (mimeType && mimeType !== match[1]) throw userError('Tipo do arquivo nao confere com o conteudo enviado.');
  const size = Number(body.size || 0);
  const bytes = Buffer.from(match[2], 'base64');
  if (bytes.length > 4_000_000 || size > 4_000_000) {
    throw userError('Arquivo muito grande. Use PDF/TXT de ate 4 MB.', 413);
  }
  const ext = match[1] === 'application/pdf' ? '.pdf' : '.txt';
  const name = `${safeUploadName(body.name)}${ext}`;
  return {
    name,
    mimeType: match[1],
    size: bytes.length,
    base64: match[2],
    bytes
  };
}

async function addAccountToPanelUser(email, accountKey) {
  if (!email || isOwner({ email, role: email === process.env.ADMIN_EMAIL ? 'owner' : 'user' })) return null;
  const users = parseAdminUsersJson();
  const user = users.find((item) => String(item.email || '').toLowerCase() === String(email).toLowerCase());
  if (!user) return null;
  user.accounts = [...new Set([...(Array.isArray(user.accounts) ? user.accounts : []), accountKey])];
  await saveVercelEnv('ADMIN_USERS_JSON', JSON.stringify(users));
  return users.map((item) => ({ email: item.email, role: item.role || 'user', accounts: item.accounts || [] }));
}

export async function testInstagramAccountConnection(account = {}) {
  const accessToken = String(process.env[account.accessTokenEnv] || '').trim();
  const userId = String(process.env[account.userIdEnv] || '').trim();
  if (!accessToken || !userId) {
    throw userError('A conta ainda não tem token e ID do Instagram configurados. Conclua o convite de ativação primeiro.', 409);
  }

  const graphBase = account.instagramLogin === 'instagram' ? 'https://graph.instagram.com/v23.0' : 'https://graph.facebook.com/v22.0';
  const profileFields = account.instagramLogin === 'instagram' ? 'id,username,account_type,media_count' : 'id,username,media_count';
  const profileResponse = await fetch(`${graphBase}/${encodeURIComponent(userId)}?fields=${profileFields}&access_token=${encodeURIComponent(accessToken)}`);
  const profile = await profileResponse.json().catch(() => ({}));
  if (!profileResponse.ok || profile.error) {
    throw userError(profile.error?.message || `Meta recusou a conexão: HTTP ${profileResponse.status}.`, profileResponse.status);
  }

  const expectedUsername = String(account.expectedUsername || '').replace(/^@/, '').trim().toLowerCase();
  const connectedUsername = String(profile.username || '').replace(/^@/, '').trim();
  if (expectedUsername && connectedUsername.toLowerCase() !== expectedUsername) {
    throw userError(`A credencial pertence a @${connectedUsername || profile.id}, mas esta conta espera @${expectedUsername}.`, 409);
  }

  let publishingPermission = null;
  try {
    const permissionsResponse = await fetch(`${graphBase}/me/permissions?access_token=${encodeURIComponent(accessToken)}`);
    const permissions = await permissionsResponse.json().catch(() => ({}));
    if (permissionsResponse.ok && Array.isArray(permissions.data)) {
      const permission = permissions.data.find((item) => item.permission === (account.instagramLogin === 'instagram' ? 'instagram_business_content_publish' : 'instagram_content_publish'));
      publishingPermission = permission ? permission.status === 'granted' : null;
    }
  } catch {
    publishingPermission = null;
  }

  return {
    ok: true,
    account: account.account,
    instagramUserId: String(profile.id || userId),
    username: connectedUsername || null,
    accountType: profile.account_type || null,
    mediaCount: Number.isFinite(Number(profile.media_count)) ? Number(profile.media_count) : null,
    publishingPermission,
    checkedAt: new Date().toISOString(),
    message: publishingPermission === false
      ? `Conta @${connectedUsername || profile.id} conectada, mas sem permissão instagram_content_publish.`
      : `Conta @${connectedUsername || profile.id} conectada e pronta para o teste visual sem publicação.`
  };
}

async function createAccountConfig(body = {}, session = null, req = null) {
  let logoAttachment;
  try { logoAttachment = normalizeBriefingLogo(body.logoAttachment); }
  catch (error) { throw userError(error.message); }
  if (String(body.editorialBriefing || '').length > 30000) throw userError('O briefing deve ter no máximo 30.000 caracteres.');
  const contentProfile = {
    ...(logoAttachment ? { logoAttachment } : {}),
    editorialBriefing: String(body.editorialBriefing || '').trim(),
    niche: String(body.niche || '').trim(),
    audience: String(body.audience || '').trim(),
    offer: String(body.offer || '').trim(),
    tone: String(body.tone || 'consultivo').trim() || 'consultivo',
    goal: String(body.goal || 'authority').trim() || 'authority',
    storyMethod: {
      ihcHanahEnabled: Boolean(body.storyMethod?.ihcHanahEnabled)
    }
  };
  const brandSummary = normalizeBrandSummary(body.brandSummary || {});
  const brandPalette = {
    ...normalizeBrandPalette(body.brandPalette || {}),
    enabled: Boolean(body.brandPaletteEnabled)
  };
  if (!contentProfile.niche || !contentProfile.audience || !contentProfile.offer) {
    throw userError('Informe nicho, publico ideal e oferta principal para criar a conta.');
  }

  const base = await githubJson('git/ref/heads/main');
  const parent = base.object.sha;
  const [accountsFile, contentFile, queueFile] = await Promise.all([
    readGithubConfig(ACCOUNTS_FILE_PATH, parent),
    readGithubConfig(CONTENT_FILE_PATH, parent),
    readGithubConfig(SCHEDULED_FILE_PATH, parent)
  ]);
  const { accountKey, expectedUsername, envPrefix, scheduleUtc } = onboardingIdentity(body, accountsFile.data);
  const brandName = String(body.brandName || expectedUsername || accountKey).trim();
  const footerText = String(body.footerText || brandName).trim();
  if (contentFile.data.some(item => item.account === accountKey) || queueFile.data.some(item => item.account === accountKey)) throw userError('Já existem registros desta conta. Revise o cadastro antes de tentar novamente.', 409);

  const newAccount = {
    account: accountKey,
    expectedUsername,
    brandName,
    footerText,
    accessTokenEnv: `${envPrefix}_INSTAGRAM_ACCESS_TOKEN`,
    userIdEnv: `${envPrefix}_INSTAGRAM_USER_ID`,
    imgbbKeyEnv: 'IMGBB_API_KEY',
    contentProfile: { ...contentProfile, visualDirection: 'anatex-editorial', curatedOnly: true },
    instagramLogin: 'instagram',
    brandSummary,
    brandPalette: { ...brandPalette, enabled: true },
    clientProfile: {
      contactName: String(body.contactName || '').trim(),
      email: String(body.clientEmail || '').trim().toLowerCase(),
      whatsapp: String(body.whatsapp || '').trim(),
      businessType: String(body.businessType || contentProfile.niche).trim(),
      plan: ['starter', 'professional', 'agency'].includes(body.plan) ? body.plan : 'starter',
      status: 'onboarding',
      approvalMode: body.approvalMode === 'automatic' ? 'automatic' : 'approval',
      monthlyPrice: Math.max(0, Number(body.monthlyPrice) || 0),
      startedAt: new Date().toISOString()
    },
    onboarding: {
      status: 'awaiting_connection',
      inviteCreatedAt: new Date().toISOString(),
      inviteExpiresInHours: 48
    },
    scheduleUtc,
    ...(session && !isOwner(session) ? { ownerEmail: session.email } : {})
  };

  accountsFile.data.push(newAccount);
  contentFile.data.push({
    account: accountKey,
    packs: starterPacks(contentProfile, brandName || accountKey)
  });
  if (!queueFile.data.some((item) => item.account === accountKey)) {
    queueFile.data.push({ account: accountKey, posts: [] });
  }

  const inviteToken = createSignedOnboardingToken({ account: accountKey, email: newAccount.clientProfile.email });
  await commitConfigBatch(githubJson, parent, [
    { path: ACCOUNTS_FILE_PATH, data: accountsFile.data },
    { path: CONTENT_FILE_PATH, data: contentFile.data },
    { path: SCHEDULED_FILE_PATH, data: queueFile.data }
  ], `Add Instagram account ${accountKey}`);
  const users = session && !isOwner(session)
    ? await addAccountToPanelUser(session.email, accountKey)
    : null;

  const inviteUrl = `${req ? publicBaseUrl(req) : 'https://cliente-x-instagram.vercel.app'}/ativar?token=${encodeURIComponent(inviteToken)}`;

  return {
    ok: true,
    account: newAccount,
    users,
    inviteUrl,
    message: `Conta ${accountKey} criada. Envie o convite para o cliente conectar o Instagram sem compartilhar senha.`
  };
}

async function updateAccountProfile(body = {}, session = null) {
  const accountKey = normalizeAccountKey(body.account);
  const accountsFile = await readGithubConfig(ACCOUNTS_FILE_PATH);
  const index = accountsFile.data.findIndex((item) => item.account === accountKey);
  if (index === -1) throw userError(`Conta ${accountKey} nao encontrada.`, 404);
  if (!canAccessAccount(session, accountsFile.data[index])) {
    throw userError('Seu usuario nao pode alterar esta conta.', 403);
  }

  const savedRadar = accountsFile.data[index].contentProfile?.radar || {};
  const radarSources = normalizeEditorialSources(body.radar?.sources);
  const radar = {
    enabled: typeof body.radar?.enabled === 'boolean'
      ? body.radar.enabled
      : (typeof savedRadar.enabled === 'boolean' ? savedRadar.enabled : accountKey === 'cliente-x'),
    maxAgeDays: Math.max(1, Math.min(90, Number(body.radar?.maxAgeDays) || Number(savedRadar.maxAgeDays) || 60)),
    keywords: Array.isArray(body.radar?.keywords)
      ? body.radar.keywords.map((item) => String(item || '').trim()).filter(Boolean).slice(0, 30)
      : (Array.isArray(savedRadar.keywords) ? savedRadar.keywords : []),
    excludeKeywords: Array.isArray(body.radar?.excludeKeywords)
      ? body.radar.excludeKeywords.map((item) => String(item || '').trim()).filter(Boolean).slice(0, 30)
      : (Array.isArray(savedRadar.excludeKeywords) ? savedRadar.excludeKeywords : []),
    sources: radarSources.length ? radarSources : (Array.isArray(body.radar?.sources) ? [] : normalizeEditorialSources(savedRadar.sources))
  };
  if (radar.enabled && !radar.sources.length) {
    throw userError('Para ligar o Radar, informe ao menos uma fonte oficial com nome e URL HTTPS.');
  }
  const contentProfile = {
    niche: String(body.niche || '').trim(),
    audience: String(body.audience || '').trim(),
    offer: String(body.offer || '').trim(),
    tone: String(body.tone || 'consultivo').trim() || 'consultivo',
    goal: String(body.goal || accountsFile.data[index].contentProfile?.goal || 'authority').trim() || 'authority',
    storyMethod: {
      ...accountsFile.data[index].contentProfile?.storyMethod,
      ihcHanahEnabled: Boolean(body.storyMethod?.ihcHanahEnabled)
    },
    radar,
    bottiniVoice: accountsFile.data[index].contentProfile?.bottiniVoice,
    visualDirection: accountsFile.data[index].contentProfile?.visualDirection || 'anatex-editorial'
  };
  const brandSummary = normalizeBrandSummary(body.brandSummary || accountsFile.data[index].brandSummary || {});
  const brandPalette = {
    ...normalizeBrandPalette(body.brandPalette || accountsFile.data[index].brandPalette || {}),
    ...(accountsFile.data[index].brandPalette?.template === 'mjm-digital' && { template: 'mjm-digital' }),
    enabled: Boolean(body.brandPaletteEnabled)
  };
  const avatarUrls = Array.isArray(body.avatarUrls)
    ? body.avatarUrls.map((item) => String(item || '').trim()).filter(Boolean).slice(0, 24)
    : Array.isArray(accountsFile.data[index].avatarRotation?.urls)
      ? accountsFile.data[index].avatarRotation.urls
      : [];
  const avatarRotation = {
    enabled: Boolean(body.avatarRotationEnabled),
    urls: avatarUrls
  };
  if (!contentProfile.niche || !contentProfile.audience || !contentProfile.offer) {
    throw userError('Informe nicho, publico ideal e oferta principal para atualizar a conta.');
  }

  accountsFile.data[index] = {
    ...accountsFile.data[index],
    expectedUsername: String(body.expectedUsername || accountsFile.data[index].expectedUsername || '').replace(/^@/, '').trim(),
    brandName: String(body.brandName || accountsFile.data[index].brandName || accountKey).trim(),
    footerText: String(body.footerText || accountsFile.data[index].footerText || 'IA aplicada a empresas').trim(),
    contentProfile,
    brandSummary,
    brandPalette,
    avatarRotation
  };

  await writeGithubConfig(ACCOUNTS_FILE_PATH, accountsFile.data, accountsFile.sha, `Update profile for ${accountKey}`);
  return {
    ok: true,
    account: accountsFile.data[index],
    message: `Perfil editorial de ${accountKey} atualizado. As próximas postagens automáticas usarão esse direcionamento.`
  };
}

async function updatePostingLogic(body = {}, session = null) {
  const accountKey = normalizeAccountKey(body.account);
  const accountsFile = await readGithubConfig(ACCOUNTS_FILE_PATH);
  const index = accountsFile.data.findIndex((item) => item.account === accountKey);
  if (index === -1) throw userError(`Conta ${accountKey} nao encontrada.`, 404);
  if (!canAccessAccount(session, accountsFile.data[index])) {
    throw userError('Seu usuario nao pode alterar esta conta.', 403);
  }

  const ihcHanahEnabled = body.ihcHanahEnabled === true;
  accountsFile.data[index] = {
    ...accountsFile.data[index],
    contentProfile: {
      ...accountsFile.data[index].contentProfile,
      storyMethod: {
        ...accountsFile.data[index].contentProfile?.storyMethod,
        ihcHanahEnabled
      }
    }
  };

  await writeGithubConfig(ACCOUNTS_FILE_PATH, accountsFile.data, accountsFile.sha, `Update posting logic for ${accountKey}`);
  return {
    ok: true,
    account: accountsFile.data[index],
    ihcHanahEnabled,
    message: `Metodo IHC da Hanah ${ihcHanahEnabled ? 'ligado' : 'desligado'} para ${accountKey}.`
  };
}

function normalizeBottiniVoice(body = {}) {
  const defaults = ['incrível', 'sensacional', 'excelente', 'imperdível', 'isso tem qualidade'];
  const words = (Array.isArray(body.words) ? body.words : defaults)
    .map((item) => String(item || '').trim()).filter(Boolean)
    .filter((item, index, items) => items.findIndex((value) => value.toLocaleLowerCase('pt-BR') === item.toLocaleLowerCase('pt-BR')) === index)
    .slice(0, 12).map((item) => item.slice(0, 40));
  return {
    enabled: body.enabled === true,
    intensity: ['low', 'balanced', 'high'].includes(body.intensity) ? body.intensity : 'balanced',
    words: words.length ? words : defaults
  };
}

async function updateBottiniVoice(body = {}, session = null) {
  const accountKey = normalizeAccountKey(body.account);
  const accountsFile = await readGithubConfig(ACCOUNTS_FILE_PATH);
  const index = accountsFile.data.findIndex((item) => item.account === accountKey);
  if (index === -1) throw userError(`Conta ${accountKey} nao encontrada.`, 404);
  if (!canAccessAccount(session, accountsFile.data[index])) throw userError('Seu usuario nao pode alterar esta conta.', 403);
  const bottiniVoice = normalizeBottiniVoice(body);
  accountsFile.data[index] = {
    ...accountsFile.data[index],
    contentProfile: { ...accountsFile.data[index].contentProfile, bottiniVoice }
  };
  await writeGithubConfig(ACCOUNTS_FILE_PATH, accountsFile.data, accountsFile.sha, `Update Bottini voice for ${accountKey}`);
  return { ok: true, account: accountsFile.data[index], bottiniVoice, message: `Botao Bottini ${bottiniVoice.enabled ? 'ligado' : 'desligado'} para ${accountKey}.` };
}

async function updateClientStatus(body = {}, session = null) {
  if (!isOwner(session)) throw userError('Somente o administrador principal pode alterar contratos.', 403);
  const accountKey = normalizeAccountKey(body.account);
  const status = ['onboarding', 'active', 'paused'].includes(body.status) ? body.status : 'onboarding';
  const accountsFile = await readGithubConfig(ACCOUNTS_FILE_PATH);
  const index = accountsFile.data.findIndex((item) => item.account === accountKey);
  if (index === -1) throw userError(`Conta ${accountKey} nao encontrada.`, 404);
  accountsFile.data[index].clientProfile = {
    ...(accountsFile.data[index].clientProfile || {}),
    status,
    updatedAt: new Date().toISOString()
  };
  await writeGithubConfig(ACCOUNTS_FILE_PATH, accountsFile.data, accountsFile.sha, `Update client status ${accountKey}`);
  return { ok: true, account: accountsFile.data[index], message: `Cliente ${accountKey}: ${status}.` };
}

async function uploadBrandDocument(body = {}, session = null) {
  const accountKey = normalizeAccountKey(body.account);
  const accountsFile = await readGithubConfig(ACCOUNTS_FILE_PATH);
  const index = accountsFile.data.findIndex((item) => item.account === accountKey);
  if (index === -1) throw userError(`Conta ${accountKey} nao encontrada.`, 404);
  if (!canAccessAccount(session, accountsFile.data[index])) {
    throw userError('Seu usuario nao pode alterar esta conta.', 403);
  }

  const document = decodeBrandDocument(body);
  const documentAnalysis = await analyzeBrandDocument(document.bytes, document.mimeType);
  const uploadedAt = new Date().toISOString();
  const stamp = uploadedAt.replace(/[:.]/g, '-');
  const path = `docs/uploads/brand-documents/${accountKey}/${stamp}-${document.name}`;
  await writeGithubFile(path, document.base64, `Upload brand document for ${accountKey}`);

  accountsFile.data[index] = {
    ...accountsFile.data[index],
    brandDocument: {
      name: document.name,
      mimeType: document.mimeType,
      size: document.size,
      path: `/${path}`,
      uploadedAt,
      textPreview: documentAnalysis.textPreview,
      analysis: documentAnalysis.analysis
    }
  };

  await writeGithubConfig(ACCOUNTS_FILE_PATH, accountsFile.data, accountsFile.sha, `Attach brand document for ${accountKey}`);
  return {
    ok: true,
    account: accountsFile.data[index],
    message: `Documento ${document.name} anexado e analisado no perfil da marca.`
  };
}

async function readScheduledGroups() {
  const token = process.env.GITHUB_TOKEN || process.env.GITHUB_PAT;
  if (!token) return readJson(SCHEDULED_POSTS_PATH);

  try {
    const response = await fetch(`https://api.github.com/repos/${OWNER}/${REPO}/contents/${SCHEDULED_FILE_PATH}?ref=main`, {
      headers: {
        accept: 'application/vnd.github+json',
        authorization: `Bearer ${token}`,
        'x-github-api-version': '2022-11-28'
      }
    });
    if (!response.ok) throw new Error(`GitHub HTTP ${response.status}`);
    const file = await response.json();
    return JSON.parse(Buffer.from(file.content, 'base64').toString('utf8').replace(/^\uFEFF/, ''));
  } catch {
    return readJson(SCHEDULED_POSTS_PATH);
  }
}

async function readWeeklyProgramGroups() {
  return readConfigGroups(WEEKLY_PROGRAMS_FILE_PATH, WEEKLY_PROGRAMS_PATH);
}

async function readBioPage() {
  return readConfigGroups(BIO_PAGE_FILE_PATH, BIO_PAGE_PATH);
}

function bioText(value, maxLength = 300) {
  return String(value || '').trim().slice(0, maxLength);
}

function bioUrl(value, { allowLocal = false } = {}) {
  const url = String(value || '').trim().slice(0, 2000);
  if (allowLocal && /^\/[a-z0-9/_\-.]+$/i.test(url)) return url;
  if (!/^https:\/\//i.test(url)) throw userError('Os links da página Bio precisam começar com https://.');
  return url;
}

function normalizeBioPage(value = {}) {
  const links = (Array.isArray(value.links) ? value.links : []).slice(0, 10).map((link, index) => ({
    icon: bioText(link.icon, 8) || '🔗',
    iconUrl: link.iconUrl ? bioUrl(link.iconUrl, { allowLocal: true }) : '',
    title: bioText(link.title, 80),
    description: bioText(link.description, 180),
    url: bioUrl(link.url),
    primary: Boolean(link.primary) && index === (value.links || []).findIndex((item) => item?.primary)
  }));
  if (!bioText(value.headline, 120)) throw userError('Informe o título principal da página Bio.');
  if (!links.length || links.some((link) => !link.title)) throw userError('Cadastre pelo menos um botão com título e link.');
  return {
    avatarUrl: bioUrl(value.avatarUrl, { allowLocal: true }),
    eyebrow: bioText(value.eyebrow, 60),
    headline: bioText(value.headline, 120),
    introStrong: bioText(value.introStrong, 220),
    introText: bioText(value.introText, 300),
    instagramUrl: bioUrl(value.instagramUrl),
    instagramLabel: bioText(value.instagramLabel, 80),
    links,
    updatedAt: new Date().toISOString()
  };
}

async function updateBioPage(body = {}, session = null) {
  if (!session) throw userError('Login de admin necessario para editar a página Bio.', 401);
  const bio = normalizeBioPage(body.bioPage || {});
  const file = await readGithubConfig(BIO_PAGE_FILE_PATH);
  await writeGithubConfig(BIO_PAGE_FILE_PATH, bio, file.sha, 'Update public bio page');
  return { ok: true, bioPage: bio, message: 'Página Bio salva e atualizada.' };
}

function normalizeWeeklyProgram(program = {}) {
  const id = String(program.id || `program-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`).trim();
  const name = String(program.name || '').trim();
  const title = String(program.title || name).trim();
  const time = String(program.time || '').trim();
  const weekdays = Array.from(new Set((program.weekdays || []).map(Number)))
    .filter((day) => Number.isInteger(day) && day >= 0 && day <= 6)
    .sort((a, b) => a - b);
  if (!name) throw userError('Informe o nome do programa.');
  if (!/^([01]\d|2[0-3]):([0-5]\d)$/.test(time)) throw userError(`Horario invalido em ${name}. Use HH:MM.`);
  if (!weekdays.length) throw userError(`Escolha pelo menos um dia da semana para ${name}.`);
  return {
    id,
    status: program.status === 'paused' ? 'paused' : 'active',
    name,
    title,
    host: String(program.host || '').trim(),
    weekdays,
    time,
    mode: ['story-only', 'feed-only', 'reel-only', 'reel-and-story'].includes(program.mode) ? program.mode : 'feed-and-story',
    description: String(program.description || '').trim(),
    callToAction: String(program.callToAction || '').trim(),
    imagePath: String(program.imagePath || '').trim(),
    imageUrl: String(program.imageUrl || '').trim(),
    feedImagePath: String(program.feedImagePath || program.imagePath || '').trim(),
    feedImageUrl: String(program.feedImageUrl || program.imageUrl || '').trim(),
    storyImagePath: String(program.storyImagePath || '').trim(),
    storyImageUrl: String(program.storyImageUrl || '').trim(),
    lastPublishedDate: String(program.lastPublishedDate || '').trim(),
    lastPublishedAt: String(program.lastPublishedAt || '').trim(),
    updatedAt: new Date().toISOString()
  };
}

async function updateWeeklyPrograms(body = {}, session = null) {
  const accountKey = normalizeAccountKey(body.account);
  const accounts = await readConfigGroups(ACCOUNTS_FILE_PATH, ACCOUNTS_PATH);
  const account = accounts.find((item) => item.account === accountKey);
  if (!account) throw userError(`Conta ${accountKey} nao encontrada.`, 404);
  if (!canAccessAccount(session, account)) {
    throw userError('Seu usuario nao pode alterar esta conta.', 403);
  }

  const weeklyFile = await readGithubConfig(WEEKLY_PROGRAMS_FILE_PATH);
  let group = weeklyFile.data.find((item) => item.account === accountKey);
  if (!group) {
    group = { account: accountKey, programs: [] };
    weeklyFile.data.push(group);
  }
  group.programs = (Array.isArray(body.programs) ? body.programs : []).map(normalizeWeeklyProgram);
  await writeGithubConfig(WEEKLY_PROGRAMS_FILE_PATH, weeklyFile.data, weeklyFile.sha, `Update weekly programs for ${accountKey}`);
  return {
    ok: true,
    weeklyPrograms: group.programs,
    message: 'Grade semanal salva no GitHub.'
  };
}

async function readDirectAutomationGroups() {
  const groups = await readConfigGroups(DIRECT_AUTOMATIONS_FILE_PATH, DIRECT_AUTOMATIONS_PATH);
  return groups.map((group) => ({
    ...group,
    automations: directAutomationList(group),
    deliveries: retainedDirectDeliveries(group.deliveries)
  }));
}

function retainedDirectDeliveries(deliveries = [], now = Date.now()) {
  const cutoff = now - DIRECT_DELIVERY_RETENTION_MS;
  return (Array.isArray(deliveries) ? deliveries : [])
    .filter((item) => {
      const timestamp = Date.parse(item?.receivedAt || '');
      return Number.isFinite(timestamp) && timestamp >= cutoff;
    })
    .sort((a, b) => Date.parse(a.receivedAt) - Date.parse(b.receivedAt))
    .slice(-1000);
}

function directAutomationList(group = {}) {
  if (Array.isArray(group.automations) && group.automations.length) return group.automations;
  return group.automation ? [group.automation] : [];
}

function normalizeDirectAutomation(value = {}, index = 0) {
  const keyword = String(value.keyword || '').trim().replace(/^#/, '').slice(0, 200);
  const materialUrl = String(value.materialUrl || '').trim().slice(0, 2000);
  const message = String(value.message || '').trim().slice(0, 850);
  if (!keyword) throw userError('Informe a palavra-chave que a pessoa deve comentar.');
  if (!materialUrl) throw userError('Anexe um material ou informe o link para envio.');
  if (!message) throw userError('Escreva a mensagem que sera enviada no Direct.');
  return {
    id: String(value.id || `direct-${Date.now()}-${index + 1}`).trim().replace(/[^a-z0-9_-]/gi, '-').slice(0, 80),
    name: String(value.name || `Material ${index + 1}`).trim().slice(0, 80),
    enabled: Boolean(value.enabled), keyword,
    matchMode: ['exact', 'similar'].includes(value.matchMode) ? value.matchMode : 'contains',
    mediaId: String(value.mediaId || '').trim().slice(0, 100),
    materialUrl, materialName: String(value.materialName || '').trim().slice(0, 160), message,
    publicReply: String(value.publicReply || 'Enviei o material no seu Direct.').trim().slice(0, 300),
    updatedAt: new Date().toISOString()
  };
}

function normalizeDirectAutomations(values = []) {
  const automations = (Array.isArray(values) ? values : []).slice(0, 10).map(normalizeDirectAutomation);
  if (!automations.length) throw userError('Cadastre pelo menos uma automacao de Direct.');
  const claimedTerms = new Map();
  for (const automation of automations.filter((item) => item.enabled)) {
    for (const term of directKeywordTerms(automation.keyword)) {
      if (claimedTerms.has(term)) {
        throw userError(`A palavra-chave "${term}" esta repetida nas automacoes "${claimedTerms.get(term)}" e "${automation.name}".`);
      }
      claimedTerms.set(term, automation.name);
    }
  }
  return automations;
}

function directAutomationConnected(account = {}) {
  return Boolean(
    process.env.INSTAGRAM_WEBHOOK_VERIFY_TOKEN &&
    process.env.INSTAGRAM_APP_SECRET &&
    (process.env[String(account.accessTokenEnv || '').replace(/_INSTAGRAM_ACCESS_TOKEN$/, '_INSTAGRAM_MESSAGING_ACCESS_TOKEN')]
      || process.env[account.accessTokenEnv])
  );
}

function businessInboxSettings(group) {
  const saved = group?.inboxBot || {};
  return {
    enabled: saved.enabled !== false && process.env.CLIENTE_X_INSTAGRAM_INBOX_BOT === 'true',
    claude: saved.claude !== false,
    whatsapp: saved.whatsapp !== false,
    copy: businessInboxCopy(saved.copy)
  };
}

async function updateBusinessInbox(body, session) {
  const accounts = await readConfigGroups(ACCOUNTS_FILE_PATH, ACCOUNTS_PATH);
  const account = accounts.find(item => item.account === 'cliente-x');
  if (body.account !== 'cliente-x' || !account || !canAccessAccount(session, account)) {
    throw userError('Seu usuário não pode alterar este chatbot.', 403);
  }
  const { enabled, claude, whatsapp } = body.settings || {};
  if ([enabled, claude, whatsapp].some(value => typeof value !== 'boolean')) {
    throw userError('Informe as três opções do chatbot.');
  }
  if (enabled && process.env.CLIENTE_X_INSTAGRAM_INBOX_BOT !== 'true') {
    throw userError('A ativação do chatbot está desabilitada na Vercel.');
  }
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const file = await readGithubConfig(DIRECT_AUTOMATIONS_FILE_PATH);
    let group = file.data.find(item => item.account === account.account);
    if (!group) {
      group = { account: account.account, automations: [], deliveries: [] };
      file.data.push(group);
    }
    group.inboxBot = { enabled, claude, whatsapp, copy: businessInboxCopy(body.settings.copy ?? group.inboxBot?.copy) };
    try {
      await writeGithubConfig(DIRECT_AUTOMATIONS_FILE_PATH, file.data, file.sha, 'Update Instagram inbox bot settings');
      return { ok: true, settings: businessInboxSettings(group) };
    } catch (error) {
      if (error.statusCode !== 409 || attempt === 2) throw error;
    }
  }
}

async function updateDirectAutomation(body = {}, session = null) {
  const accountKey = normalizeAccountKey(body.account);
  const accounts = await readConfigGroups(ACCOUNTS_FILE_PATH, ACCOUNTS_PATH);
  const account = accounts.find((item) => item.account === accountKey);
  if (!account) throw userError(`Conta ${accountKey} nao encontrada.`, 404);
  if (!canAccessAccount(session, account)) throw userError('Seu usuario nao pode alterar esta conta.', 403);
  const file = await readGithubConfig(DIRECT_AUTOMATIONS_FILE_PATH);
  let group = file.data.find((item) => item.account === accountKey);
  if (!group) { group = { account: accountKey, automation: null, automations: [], deliveries: [] }; file.data.push(group); }
  group.automations = normalizeDirectAutomations(body.automations || (body.automation ? [body.automation] : directAutomationList(group)));
  group.automation = group.automations[0] || null;
  group.deliveries = retainedDirectDeliveries(group.deliveries);
  await writeGithubConfig(DIRECT_AUTOMATIONS_FILE_PATH, file.data, file.sha, `Update Direct automation for ${accountKey}`);
  return {
    ok: true,
    directAutomation: { ...group, connected: directAutomationConnected(account) },
    message: `${group.automations.length} automacao(oes) de Direct salva(s) no painel.`
  };
}

async function uploadDirectMaterial(body = {}, session = null) {
  const accountKey = normalizeAccountKey(body.account);
  const accounts = await readConfigGroups(ACCOUNTS_FILE_PATH, ACCOUNTS_PATH);
  const account = accounts.find((item) => item.account === accountKey);
  if (!account || !canAccessAccount(session, account)) throw userError('Seu usuario nao pode enviar material para esta conta.', 403);
  const match = String(body.dataUrl || '').match(/^data:(application\/pdf|text\/plain|image\/png|image\/jpeg|image\/webp);base64,([A-Za-z0-9+/=]+)$/);
  if (!match) throw userError('Envie PDF, TXT, PNG, JPG ou WEBP.');
  const bytes = Buffer.from(match[2], 'base64');
  if (bytes.length > 8_000_000) throw userError('Material muito grande. Use arquivo de ate 8 MB.', 413);
  const extensions = { 'application/pdf': '.pdf', 'text/plain': '.txt', 'image/png': '.png', 'image/jpeg': '.jpg', 'image/webp': '.webp' };
  const name = `${Date.now()}-${safeUploadName(body.name || 'material')}${extensions[match[1]]}`;
  const filePath = `docs/uploads/direct-materials/${accountKey}/${name}`;
  await writeGithubFile(filePath, match[2], `Upload Direct material for ${accountKey}`);
  return { ok: true, name: String(body.name || name), url: `/${filePath}`, message: 'Material anexado ao painel.' };
}

function secureEqualText(left = '', right = '') {
  const a = Buffer.from(String(left));
  const b = Buffer.from(String(right));
  return a.length === b.length && timingSafeEqual(a, b);
}

function verifyInstagramWebhookSignature(raw, signature = '') {
  const secret = String(process.env.INSTAGRAM_APP_SECRET || '').trim();
  if (!secret) return true;
  const expected = `sha256=${createHmac('sha256', secret).update(raw).digest('hex')}`;
  return secureEqualText(expected, signature);
}

function directMessageText(automation, req) {
  const maxMessageLength = 950;
  const forwardedHost = String(req.headers['x-forwarded-host'] || req.headers.host || 'cliente-x-instagram.vercel.app').split(',')[0].trim();
  const protocol = String(req.headers['x-forwarded-proto'] || 'https').split(',')[0].trim();
  const material = new URL(automation.materialUrl, `${protocol}://${forwardedHost}`).toString();
  const expanded = automation.message.includes('{link}')
    ? automation.message.replaceAll('{link}', material)
    : `${automation.message}\n\n${material}`;
  if (expanded.length <= maxMessageLength) return expanded;

  const suffix = `\n\nMaterial: ${material}`;
  const available = Math.max(0, maxMessageLength - suffix.length);
  const messageWithoutPlaceholder = automation.message.replaceAll('{link}', '').trim();
  return `${messageWithoutPlaceholder.slice(0, available).trimEnd()}${suffix}`;
}

async function instagramRequest(path, accessToken, body) {
  // Instagram Login tokens use Instagram Graph; Facebook/system tokens use Facebook Graph.
  const graphHost = String(accessToken || '').startsWith('IG') ? 'graph.instagram.com' : 'graph.facebook.com';
  const response = await fetch(`https://${graphHost}/v23.0/${path}`, {
    method: 'POST',
    headers: { authorization: `Bearer ${accessToken}`, 'content-type': 'application/json' },
    body: JSON.stringify(body)
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(result?.error?.message || `Instagram HTTP ${response.status}`);
    error.code = result?.error?.code || null;
    error.subcode = result?.error?.error_subcode || null;
    error.httpStatus = response.status;
    throw error;
  }
  return result;
}

function normalizeDirectMatchText(value = '') {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('pt-BR')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function directKeywordTerms(value = '') {
  return [...new Set(
    String(value || '').split(/[,;\n]+/).map(normalizeDirectMatchText).filter(Boolean)
  )];
}

function editDistance(left = '', right = '') {
  const a = String(left);
  const b = String(right);
  const row = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i += 1) {
    let previous = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j += 1) {
      const current = row[j];
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, previous + (a[i - 1] === b[j - 1] ? 0 : 1));
      previous = current;
    }
  }
  return row[b.length];
}

function similarDirectTermMatches(cleanText, term) {
  const words = cleanText.split(' ').filter(Boolean);
  const termWords = term.split(' ').filter(Boolean);
  if (term === 'ia') {
    return words.some((word) => ['ia', 'ai', 'iaa'].includes(word)) || cleanText === 'i a';
  }
  if (termWords.length === 1) {
    const expected = termWords[0];
    const tolerance = expected.length >= 8 ? 2 : expected.length >= 4 ? 1 : 0;
    return words.some((word) => editDistance(word, expected) <= tolerance);
  }
  return words.some((_, start) => termWords.every((expected, offset) => {
    const actual = words[start + offset];
    if (!actual) return false;
    const tolerance = expected.length >= 8 ? 2 : expected.length >= 4 ? 1 : 0;
    return editDistance(actual, expected) <= tolerance;
  }));
}

function keywordMatches(text, automation) {
  const cleanText = normalizeDirectMatchText(text);
  const terms = directKeywordTerms(automation.keyword);
  if (!cleanText || !terms.length) return false;
  if (automation.matchMode === 'exact') return terms.includes(cleanText);
  if (automation.matchMode === 'similar') return terms.some((term) => similarDirectTermMatches(cleanText, term));
  const padded = ` ${cleanText} `;
  return terms.some((term) => padded.includes(` ${term} `));
}

export function ownDirectComment(value = {}, account = {}, accountId = '') {
  const authorId = String(value.from?.id || '');
  const authorName = String(value.from?.username || '').replace(/^@/, '').toLowerCase();
  const expected = String(account.expectedUsername || '').replace(/^@/, '').toLowerCase();
  return Boolean((authorId && authorId === String(accountId)) || (authorName && expected && authorName === expected));
}

const BUSINESS_INBOX_COPY = Object.freeze({
  "intro": "Sou o assistente da MJM Digital. Responda com o número da opção:",
  "retry": "Não consegui identificar sua escolha. Responda com 1, 2, 3 ou 4.",
  "label1": "Site ou landing page",
  "label2": "Automação com IA",
  "label3": "Pedir orçamento",
  "label4": "Falar com o Marcondes",
  "human": "Pode deixar aqui seu nome e um resumo do pedido. O Marcondes pode dar continuidade pelo Direct.",
  "quote": "Para pedir um orçamento, me conte qual é o seu negócio e o que você precisa. O Marcondes pode avaliar os detalhes por aqui.",
  "details": "Obrigado pelos detalhes! Sua mensagem fica aqui no Direct para o Marcondes continuar o atendimento e conversar com você sobre o projeto.",
  "landing": "Fazemos sim! Qual é o seu tipo de negócio e o que a landing page precisa fazer? Por exemplo, receber contatos pelo WhatsApp, captar cadastros ou apresentar uma oferta.",
  "site": "Desenvolvemos sites e landing pages para apresentar seus serviços e facilitar o contato com clientes. Qual é o seu tipo de negócio e o que você precisa que o site faça?",
  "automation": "Ajudamos empresas a aplicar IA e automação em atendimento, vendas e tarefas repetitivas. Qual processo você quer automatizar?",
  "support": "Ajudamos empresas a automatizar o atendimento. Qual parte desse processo você quer automatizar?"
});
const businessDirectMenu = { next: 'services', key: 'intro' };
const businessDirectRetryMenu = { next: 'services', key: 'retry' };

function businessInboxCopy(input) {
  return Object.fromEntries(Object.entries(BUSINESS_INBOX_COPY).map(([key, fallback]) => {
    const max = key.startsWith('label') ? 45 : 240;
    const value = typeof input?.[key] === 'string' ? input[key].trim().slice(0, max) : '';
    return [key, value || fallback];
  }));
}

function formatBusinessInboxReply(plan, copy) {
  if (plan.key !== 'intro' && plan.key !== 'retry') return copy[plan.key];
  const options = [1, 2, 3, 4].map(number => number + ' — ' + copy['label' + number]);
  return copy[plan.key] + '\n\n' + options.join('\n');
}

const businessDirectChoices = {
  '1': 'landing page',
  '2': 'automação',
  '3': 'orçamento',
  '4': 'atendente'
};

const businessDirectMenuCommand = /^(menu|opcoes|voltar ao menu)$/;
const businessManualPauseMs = 15 * 60 * 1000;

export function businessDirectReply(value, stage = '') {
  const choice = normalizeDirectMatchText(value);
  if (businessDirectMenuCommand.test(choice)) return businessDirectMenu;
  if (stage === 'handoff') return null;
  if (!stage && /^(oi|ola|opa|bom dia|boa tarde|boa noite)( tudo bem)?$/.test(choice)) return businessDirectMenu;
  const option = stage === 'services' && !/^\s*[-+]/.test(value)
    ? choice.match(/^(?:opcao )?0?([1-4])\b/)?.[1]
    : null;
  if (stage === 'services' && !option && /^(?:opcao )?\d/.test(choice)) return businessDirectRetryMenu;
  const text = option ? normalizeDirectMatchText(businessDirectChoices[option]) : choice;
  if (!text) return null;
  if (/\b(humano|atendente|falar com (uma pessoa|o marcondes))\b/.test(text)) {
    return { next: 'handoff', key: 'human' };
  }
  if (/\b(preco|precos|orcamento|valor|valores|quanto custa|prazo)\b/.test(text)) {
    return { next: 'details', key: 'quote' };
  }
  if (stage === 'details' && /^(tenho|somos|trabalho|vendemos|meu negocio|minha empresa|e para|para uma|para um)\b/.test(text)) {
    return { next: 'handoff', key: 'details' };
  }
  if (/\b(land(?:ing)?\s*pages?|pagina de (vendas|captura))\b/.test(text)) {
    return { next: 'details', key: 'landing' };
  }
  if (/\b(site|sites|landing|pagina|paginas|portfolio|vitrine)\b/.test(text)) {
    return { next: 'details', key: 'site' };
  }
  if (/\b(automacao|automacoes|ia|inteligencia artificial|chatbot)\b/.test(text)) {
    return { next: 'details', key: 'automation' };
  }
  if (/^(servicos|o que voces fazem)$/.test(text)) return businessDirectMenu;
  if (stage === 'details' && text.length >= 8 && !/^(obrigad[oa]|valeu|tudo bem|legal|perfeito)( mesmo| e voce)?$/.test(text)) {
    return { next: 'handoff', key: 'details' };
  }
  if (/\b(instagram|atendimento)\b/.test(text)) {
    return { next: 'details', key: 'support' };
  }
  return null;
}

function businessDirectFallback(text, stage) {
  if (!text.trim()) return null;
  return stage ? null : businessDirectMenu;
}

export function businessWhatsappReply(details) {
  const brief = String(details || '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 300);
  const message = 'Olá, Marcondes! Vim pelo Instagram da MJM Digital.' + (brief ? '\nMeu projeto: ' + brief : '');
  return 'Se preferir falar com a MJM Digital pelo WhatsApp, abra a mensagem preenchida e toque em Enviar: https://wa.me/554896029392?text=' + encodeURIComponent(message.toWellFormed());
}

const BUSINESS_CLAUDE_REPLIES = { sites: 'site', automation: 'automation' };

async function businessClaudeReply(value, stage, request = fetch) {
  if (stage) return null;
  const terms = normalizeDirectMatchText(value).match(/\b(empresa|negocio|divulgar|clientes|vendas|leads|captar|formulario|online|loja|projeto|digital|atender|responder|mensagens|tarefas|processos|agenda|whatsapp|integracao|integrar|crm)\b/g);
  if (!terms?.length) return null;
  const fallback = businessDirectMenu;
  const key = process.env.CLAUDE_SS_API_KEY;
  if (!key) return fallback;
  try {
    // Only fixed vocabulary is shared with the configured provider.
    const response = await request('https://claude-ss.ia.br/v1/messages', {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.timeout(2400),
      headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({
        model: 'claude-haiku-4.5',
        max_tokens: 20,
        messages: [{
          role: 'user',
          content: 'Classifique as palavras a seguir em uma opção: sites, automation ou clarification. Na dúvida, use clarification. Responda só com a opção. Palavras: ' + [...new Set(terms)].join(', ')
        }]
      })
    });
    if (!response.ok) return fallback;
    const body = await response.json();
    const decision = body.content?.find(item => item.type === 'text')?.text?.trim().toLowerCase();
    if (!Object.hasOwn(BUSINESS_CLAUDE_REPLIES, decision)) return fallback;
    return { next: 'details', key: BUSINESS_CLAUDE_REPLIES[decision] };
  } catch {
    return fallback;
  }
}

function businessDirectEvent(event, accountId, now = Date.now()) {
  const sender = String(event?.sender?.id || '');
  const recipient = String(event?.recipient?.id || '');
  const id = String(event?.message?.mid || '');
  const timestamp = Number(event?.timestamp);
  if (!sender || !accountId || sender === accountId || recipient !== accountId ||
      !id || event.message.is_echo || event.message.is_deleted || event.message.is_unsupported ||
      typeof event.message.text !== 'string' || !Number.isFinite(timestamp) ||
      timestamp > now + 60_000 || now - timestamp >= 24 * 60 * 60 * 1000) return null;
  return { id, sender, text: event.message.text, timestamp };
}

function businessDirectEcho(event, accountId, now = Date.now()) {
  const message = event?.message;
  const recipient = String(event?.recipient?.id || '');
  const timestamp = Number(event?.timestamp);
  if (String(event?.sender?.id || '') !== accountId || !recipient || recipient === accountId ||
      !message?.mid || message.is_deleted || !Number.isFinite(timestamp) ||
      timestamp > now + 60_000 || now - timestamp >= 24 * 60 * 60 * 1000) return null;
  return { id: String(message.mid), recipient, timestamp, text: message.text };
}

function businessConversationKey(accountId, participantId) {
  return createHmac('sha256', process.env.INSTAGRAM_APP_SECRET)
    .update(JSON.stringify([accountId, participantId])).digest('hex');
}

function directReplyFingerprint(text) {
  return typeof text === 'string'
    ? createHmac('sha256', process.env.INSTAGRAM_APP_SECRET).update(text).digest('hex')
    : null;
}

function directDeliveryKey(item) {
  return item.inboundMessageId ? `message:${item.inboundMessageId}` : `comment:${item.commentId}`;
}

export async function handleInstagramWebhook(body, raw, signature, req) {
  if (!verifyInstagramWebhookSignature(raw, signature)) throw userError('Assinatura do webhook da Meta invalida.', 401);
  if (body?.object !== 'instagram') return { ignored: true, reason: 'object' };

  const accounts = await readConfigGroups(ACCOUNTS_FILE_PATH, ACCOUNTS_PATH);
  const automationsFile = await readGithubConfig(DIRECT_AUTOMATIONS_FILE_PATH);
  let changed = false;
  let processed = 0;

  for (const entry of Array.isArray(body.entry) ? body.entry : []) {
    const account = accounts.find((item) => String(process.env[item.userIdEnv] || '') === String(entry.id || ''));
    if (!account || !entry.id) continue;
    const group = automationsFile.data.find((item) => item.account === account.account);
    const automations = directAutomationList(group).filter((item) => item?.enabled);
    const messagingTokenEnv = account.accessTokenEnv.replace(/_INSTAGRAM_ACCESS_TOKEN$/, '_INSTAGRAM_MESSAGING_ACCESS_TOKEN');
    const token = String(process.env[messagingTokenEnv] || process.env[account.accessTokenEnv] || '').trim();
    if (!group || !token) continue;
    group.deliveries = retainedDirectDeliveries(group.deliveries);

    // Feedback imediato só para a @chatfofinha, atrás de flag desligada
    // por padrão (CLIENTE_X_INSTAGRAM_FOFINHA_ACK=true na Vercel).
    // Roda antes do chatbot geral e registra a entrega com o mesmo
    // inboundMessageId, então o chatbot não responde a mesma mensagem
    // de novo e clientes/seguidores não recebem esta resposta.
    if (account.account === 'cliente-x' && fofinhaAckEnabled()) {
      const accountId = String(entry.id);
      const events = Array.isArray(entry.messaging) ? entry.messaging : [];
      for (const event of events) {
        const inbound = fofinhaAckEvent(event, accountId);
        if (!inbound || group.deliveries.some(item => item.inboundMessageId === inbound.id)) continue;
        const delivery = {
          inboundMessageId: inbound.id,
          inboundAt: inbound.timestamp,
          senderId: inbound.sender,
          conversationKey: process.env.INSTAGRAM_APP_SECRET
            ? businessConversationKey(accountId, inbound.sender) : null,
          conversationStage: 'handoff',
          replyFingerprint: process.env.INSTAGRAM_APP_SECRET
            ? directReplyFingerprint(FOFINHA_ACK_TEXT) : null,
          automationName: 'Feedback imediato Fofinha',
          receivedAt: new Date().toISOString(),
          status: 'pending',
          attempts: 1
        };
        // Reserva antes de enviar: o SHA do GitHub é a trava contra
        // entregas duplicadas do mesmo evento pelo webhook.
        group.deliveries.push(delivery);
        const reservation = await writeGithubConfig(DIRECT_AUTOMATIONS_FILE_PATH, automationsFile.data, automationsFile.sha, 'Reserve Fofinha immediate Direct feedback before sending');
        automationsFile.sha = reservation.content.sha;
        try {
          const reply = await instagramRequest(`${encodeURIComponent(entry.id)}/messages`, token, {
            recipient: { id: inbound.sender },
            message: { text: FOFINHA_ACK_TEXT }
          });
          delivery.status = 'sent';
          delivery.messageId = reply.message_id || null;
          processed += 1;
        } catch (error) {
          delivery.status = 'failed';
          delivery.error = 'A Meta não confirmou o envio do feedback imediato.';
          delivery.errorCode = error.code || null;
          delivery.errorSubcode = error.subcode || null;
          delivery.httpStatus = error.httpStatus || null;
        }
        delivery.completedAt = new Date().toISOString();
        group.deliveries = retainedDirectDeliveries(group.deliveries);
        changed = true;
      }
    }

    const inboxSettings = businessInboxSettings(group);
    if (account.account === 'cliente-x' && inboxSettings.enabled) {
      const accountId = String(entry.id);
      const events = Array.isArray(entry.messaging) ? entry.messaging : [];
      for (const event of events) {
        const echo = businessDirectEcho(event, accountId);
        if (!echo || group.deliveries.some(item => item.messageId === echo.id || item.inboundMessageId === echo.id)) continue;
        const conversationKey = businessConversationKey(accountId, echo.recipient);
        const fingerprint = directReplyFingerprint(echo.text);
        // The echo id uses another format than the send API message_id, so
        // match the bot's own sends by reply fingerprint too (pending or
        // already sent) — otherwise the echo is recorded as a manual reply
        // and the bot pauses for 15 minutes after its own message.
        const ownEcho = fingerprint && group.deliveries.some(item =>
          (item.status === 'pending' || item.status === 'sent') && item.replyFingerprint === fingerprint &&
          (!item.conversationKey || item.conversationKey === conversationKey) &&
          Math.abs(echo.timestamp - Date.parse(item.completedAt || item.receivedAt)) < 60_000);
        if (ownEcho) continue;

        group.deliveries.push({
          inboundMessageId: echo.id,
          inboundAt: echo.timestamp,
          conversationKey,
          conversationStage: 'manual',
          automationName: 'Atendimento manual',
          receivedAt: new Date().toISOString(),
          status: 'manual'
        });
        const reservation = await writeGithubConfig(DIRECT_AUTOMATIONS_FILE_PATH, automationsFile.data, automationsFile.sha, 'Pause Instagram inbox automation after manual reply');
        automationsFile.sha = reservation.content.sha;
      }

      for (const event of events) {
        const inbound = businessDirectEvent(event, String(entry.id));
        if (!inbound || group.deliveries.some(item => item.inboundMessageId === inbound.id)) continue;
        const conversationKey = businessConversationKey(accountId, inbound.sender);
        const lastManualAt = group.deliveries.reduce((latest, item) =>
          item.conversationKey === conversationKey && item.status === 'manual' && item.inboundAt <= inbound.timestamp
            ? Math.max(latest, item.inboundAt)
            : latest, 0);
        const previous = group.deliveries.filter(item => item.conversationKey === conversationKey &&
          item.status === 'sent' && item.inboundAt <= inbound.timestamp &&
          inbound.timestamp - item.inboundAt < 24 * 60 * 60 * 1000)
          .reduce((latest, item) => !latest || item.inboundAt >= latest.inboundAt ? item : latest, null);
        const resumedAfterManualReply = previous && previous.inboundAt > lastManualAt;
        const manualReplyIsLatest = lastManualAt > 0 && !resumedAfterManualReply;
        if (manualReplyIsLatest && inbound.timestamp - lastManualAt < businessManualPauseMs &&
            !businessDirectMenuCommand.test(normalizeDirectMatchText(inbound.text))) continue;
        const stage = manualReplyIsLatest ? undefined : previous?.conversationStage;
        const replyPlan = businessDirectReply(inbound.text, stage) || (inboxSettings.claude ? await businessClaudeReply(inbound.text, stage) : null);
        const selectedReply = replyPlan || businessDirectFallback(inbound.text, stage);
        if (!selectedReply) continue;
        const selectedText = formatBusinessInboxReply(selectedReply, inboxSettings.copy);
        const replyText = selectedReply.next === 'handoff' && inboxSettings.whatsapp
          ? selectedText + '\n\n' + businessWhatsappReply(stage === 'details' ? inbound.text : '')
          : selectedText;
        const delivery = {
          inboundMessageId: inbound.id,
          inboundAt: inbound.timestamp,
          conversationKey,
          conversationStage: selectedReply.next,
          replyFingerprint: directReplyFingerprint(replyText),
          automationName: 'Atendimento MJM Digital',
          receivedAt: new Date().toISOString(),
          status: 'pending',
          attempts: 1
        };
        group.deliveries.push(delivery);
        const reservation = await writeGithubConfig(DIRECT_AUTOMATIONS_FILE_PATH, automationsFile.data, automationsFile.sha, 'Reserve Instagram inbox reply before sending');
        automationsFile.sha = reservation.content.sha;
        try {
          const reply = await instagramRequest(`${encodeURIComponent(entry.id)}/messages`, token, {
            recipient: { id: inbound.sender },
            message: { text: replyText }
          });
          delivery.status = 'sent';
          delivery.messageId = reply.message_id || null;
          processed += 1;
        } catch (error) {
          delivery.status = 'failed';
          delivery.error = 'A Meta não confirmou o envio da resposta automática.';
          delivery.errorCode = error.code || null;
          delivery.errorSubcode = error.subcode || null;
          delivery.httpStatus = error.httpStatus || null;
        }
        delivery.completedAt = new Date().toISOString();
        group.deliveries = retainedDirectDeliveries(group.deliveries);
        changed = true;
      }
    }

    for (const change of Array.isArray(entry.changes) ? entry.changes : []) {
      if (change.field !== 'comments') continue;
      const value = change.value || {};
      if (ownDirectComment(value, account, entry.id)) continue;
      const commentId = String(value.id || value.comment_id || '');
      const mediaId = String(value.media?.id || value.media_id || '');
      if (!commentId || group.deliveries.some((item) => String(item.commentId) === commentId)) continue;
      const automation = automations.find((item) => (!item.mediaId || item.mediaId === mediaId) && keywordMatches(value.text, item));
      if (!automation) continue;

      const replyText = directMessageText(automation, req);
      const delivery = {
        commentId,
        replyFingerprint: directReplyFingerprint(replyText),
        mediaId,
        username: String(value.from?.username || ''),
        commentText: String(value.text || '').trim().slice(0, 120),
        automationId: automation.id || null,
        automationName: automation.name || automation.keyword,
        receivedAt: new Date().toISOString(),
        status: 'pending',
        attempts: 1
      };
      // Reserve the comment before sending. The GitHub SHA is a compare-and-swap
      // lock: concurrent webhook deliveries cannot both acquire the same version.
      group.deliveries.push(delivery);
      const reservation = await writeGithubConfig(DIRECT_AUTOMATIONS_FILE_PATH, automationsFile.data, automationsFile.sha, 'Reserve Instagram Direct comment before sending');
      automationsFile.sha = reservation.content.sha;
      try {
        const privateReply = await instagramRequest(`${encodeURIComponent(entry.id)}/messages`, token, {
          recipient: { comment_id: commentId },
          message: { text: replyText }
        });
        delivery.status = 'sent';
        delivery.messageId = privateReply.message_id || null;
        delivery.recipientId = privateReply.recipient_id || null;
        if (automation.publicReply) {
          try {
            const publicReply = await instagramRequest(`${encodeURIComponent(commentId)}/replies`, token, { message: automation.publicReply });
            delivery.publicReplyId = publicReply.id || null;
          } catch (error) {
            delivery.publicReplyError = String(error.message || error).slice(0, 300);
          }
        }
        processed += 1;
      } catch (error) {
        delivery.status = 'failed';
        delivery.error = String(error.message || error).slice(0, 300);
        delivery.errorCode = error.code || null;
        delivery.errorSubcode = error.subcode || null;
        delivery.httpStatus = error.httpStatus || null;
      }
      delivery.completedAt = new Date().toISOString();
      group.deliveries = retainedDirectDeliveries(group.deliveries);
      changed = true;
    }
  }

  if (changed) {
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const latest = await readGithubConfig(DIRECT_AUTOMATIONS_FILE_PATH);
      for (const updated of automationsFile.data) {
        const target = latest.data.find(item => item.account === updated.account);
        if (!target) continue;
        const completed = new Map((updated.deliveries || []).filter(item => item.completedAt).map(item => [directDeliveryKey(item), item]));
        target.deliveries = (target.deliveries || []).map(item => completed.get(directDeliveryKey(item)) || item);
      }
      try {
        await writeGithubConfig(DIRECT_AUTOMATIONS_FILE_PATH, latest.data, latest.sha, 'Record Instagram Direct automation delivery');
        break;
      } catch (error) {
        if (error.statusCode !== 409 || attempt === 2) throw error;
      }
    }
  }
  return { processed };
}

const CLIENTE_X_WORKFLOWS = [
  ['Feed automático', 'instagram-feed-cliente-x.yml'],
  ['Vigia de backup', 'instagram-watchdog-backup.yml'],
  ['Reposição autoral', 'authorial-reserve.yml']
];

const monitorConfig = (name) => githubJson(
  `contents/automation/instagram-template/config/${name}.json?ref=main`,
  { headers: { accept: 'application/vnd.github.raw+json' }, signal: AbortSignal.timeout(5000) }
);

async function readPublicationMonitor() {
  const results = await Promise.allSettled([
    ...CLIENTE_X_WORKFLOWS.map(([, workflow]) => githubJson(
      `actions/workflows/${workflow}/runs?branch=main&per_page=1`,
      { signal: AbortSignal.timeout(5000) }
    )),
    monitorConfig('published-slots'),
    monitorConfig('authorial-reserve')
  ]);
  const workflows = CLIENTE_X_WORKFLOWS.map(([label], index) => {
    const result = results[index];
    const run = result.value?.workflow_runs?.[0];
    return {
      label, available: result.status === 'fulfilled',
      id: run?.id, status: run?.status, conclusion: run?.conclusion, updatedAt: run?.updated_at
    };
  });
  const ledger = results[CLIENTE_X_WORKFLOWS.length];
  const confirmation = Array.isArray(ledger.value) ? ledger.value
    .filter((entry) => entry.account === 'cliente-x' && entry.status === 'published' && Date.parse(entry.publishedAt))
    .reduce((latest, entry) => !latest || Date.parse(entry.publishedAt) > Date.parse(latest.publishedAt) ? entry : latest, null) : null;
  const stock = results[CLIENTE_X_WORKFLOWS.length + 1].value?.automaticRecovery;
  return {
    workflows,
    confirmationAvailable: Array.isArray(ledger.value),
    confirmed: confirmation && { publishedAt: confirmation.publishedAt, runId: confirmation.workflowRun },
    stock: stock ? { phase: stock.phase, nextAttemptAt: stock.nextAttemptAt, checkedAt: stock.checkedAt } : null
  };
}

async function readWatchdogErrors() {
  return readConfigGroups(WATCHDOG_ERRORS_FILE_PATH, WATCHDOG_ERRORS_PATH);
}

async function readConfigGroups(filePath, localPath) {
  const token = process.env.GITHUB_TOKEN || process.env.GITHUB_PAT;
  if (!token) return readJson(localPath);

  try {
    const response = await fetch(`https://api.github.com/repos/${OWNER}/${REPO}/contents/${filePath}?ref=main`, {
      headers: {
        accept: 'application/vnd.github+json',
        authorization: `Bearer ${token}`,
        'x-github-api-version': '2022-11-28'
      }
    });
    if (!response.ok) throw new Error(`GitHub HTTP ${response.status}`);
    const file = await response.json();
    return JSON.parse(Buffer.from(file.content, 'base64').toString('utf8').replace(/^\uFEFF/, ''));
  } catch {
    return readJson(localPath);
  }
}

function threadsRedirectUri(req) {
  const forwardedHost = String(req.headers['x-forwarded-host'] || req.headers.host || 'cliente-x-instagram.vercel.app').split(',')[0].trim();
  const protocol = String(req.headers['x-forwarded-proto'] || 'https').split(',')[0].trim();
  return `${protocol}://${forwardedHost}/api/state?threads=callback`;
}

function publicBaseUrl(req) {
  const forwardedHost = String(req.headers['x-forwarded-host'] || req.headers.host || 'cliente-x-instagram.vercel.app').split(',')[0].trim();
  const protocol = String(req.headers['x-forwarded-proto'] || 'https').split(',')[0].trim();
  return `${protocol}://${forwardedHost}`;
}

function instagramRedirectUri(req) {
  return `${publicBaseUrl(req)}/api/state`;
}

function onboardingSecret() {
  return String(process.env.ADMIN_SESSION_SECRET || '').trim();
}

function createSignedOnboardingToken(payload, ttlMs = 48 * 60 * 60 * 1000) {
  if (!onboardingSecret()) throw userError('Configure ADMIN_SESSION_SECRET para gerar convites seguros.', 503);
  const encoded = Buffer.from(JSON.stringify({ ...payload, expiresAt: Date.now() + ttlMs })).toString('base64url');
  const signature = createHmac('sha256', onboardingSecret()).update(encoded).digest('base64url');
  return `${encoded}.${signature}`;
}

function verifySignedOnboardingToken(value) {
  const [payload, signature] = String(value || '').split('.');
  if (!payload || !signature || !onboardingSecret()) throw userError('Convite inválido.', 400);
  const expected = createHmac('sha256', onboardingSecret()).update(payload).digest('base64url');
  const left = Buffer.from(signature);
  const right = Buffer.from(expected);
  if (left.length !== right.length || !timingSafeEqual(left, right)) throw userError('Assinatura do convite inválida.', 400);
  const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
  if (!decoded.account || Number(decoded.expiresAt) < Date.now()) throw userError('Este convite expirou. Solicite um novo link.', 410);
  return decoded;
}

async function onboardingAccount(accountKey) {
  const accounts = await readConfigGroups(ACCOUNTS_FILE_PATH, ACCOUNTS_PATH);
  return requireConfiguredAccount(accounts, accountKey);
}

function publicOnboardingAccount(account) {
  const connected = Boolean(process.env[account.accessTokenEnv] && process.env[account.userIdEnv]);
  return {
    account: account.account,
    brandName: account.brandName,
    expectedUsername: account.expectedUsername || '',
    contactName: account.clientProfile?.contactName || '',
    status: connected ? 'connected' : (account.onboarding?.status || 'awaiting_connection'),
    connected,
    checklist: {
      companyCreated: true,
      professionalAccount: connected,
      instagramConnected: connected,
      permissionsGranted: connected,
      ready: connected
    }
  };
}

async function markInstagramOnboardingConnected(accountKey, profile) {
  const accountsFile = await readGithubConfig(ACCOUNTS_FILE_PATH);
  const index = accountsFile.data.findIndex((item) => item.account === accountKey);
  if (index === -1) throw userError(`Conta ${accountKey} não encontrada.`, 404);
  accountsFile.data[index] = {
    ...accountsFile.data[index],
    expectedUsername: String(profile.username || accountsFile.data[index].expectedUsername || '').replace(/^@/, ''),
    onboarding: {
      ...(accountsFile.data[index].onboarding || {}),
      status: 'connected',
      connectedAt: new Date().toISOString(),
      instagramUserId: String(profile.user_id || profile.id || '')
    }
  };
  await writeGithubConfig(ACCOUNTS_FILE_PATH, accountsFile.data, accountsFile.sha, `Connect Instagram onboarding for ${accountKey}`);
}

async function completeInstagramOAuth(req, account, code) {
  const appId = String(process.env.INSTAGRAM_APP_ID || '').trim();
  const appSecret = String(process.env.INSTAGRAM_APP_SECRET || '').trim();
  if (!appId || !appSecret) throw userError('Configure INSTAGRAM_APP_ID e INSTAGRAM_APP_SECRET antes de receber clientes.', 503);
  const tokenResponse = await fetch('https://api.instagram.com/oauth/access_token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: appId, client_secret: appSecret, grant_type: 'authorization_code', redirect_uri: instagramRedirectUri(req), code })
  });
  const tokenText = await tokenResponse.text();
  let tokenPayload = {};
  try { tokenPayload = JSON.parse(tokenText); } catch {}
  if (Array.isArray(tokenPayload.data)) {
    if (tokenPayload.data.length !== 1) throw userError('A Meta retornou uma autorização ambígua.', 400);
    tokenPayload = tokenPayload.data[0];
  }
  const exactUserId = tokenText.match(/"user_id"\s*:\s*"?(\d+)"?/);
  if (exactUserId) tokenPayload.user_id = exactUserId[1];
  if (!tokenResponse.ok || !tokenPayload.access_token) throw userError(tokenPayload.error_message || tokenPayload.error?.message || 'A Meta recusou a autorização do Instagram.', tokenResponse.status);
  const longUrl = new URL('https://graph.instagram.com/access_token');
  longUrl.searchParams.set('grant_type', 'ig_exchange_token');
  longUrl.searchParams.set('client_secret', appSecret);
  longUrl.searchParams.set('access_token', tokenPayload.access_token);
  const longResponse = await fetch(longUrl);
  const longPayload = await longResponse.json().catch(() => ({}));
  const accessToken = longResponse.ok && longPayload.access_token ? longPayload.access_token : tokenPayload.access_token;
  const profileResponse = await fetch(`https://graph.instagram.com/v26.0/me?fields=user_id,username&access_token=${encodeURIComponent(accessToken)}`);
  const profileText = await profileResponse.text();
  let profilePayload = {};
  try { profilePayload = JSON.parse(profileText); } catch {}
  const profile = Array.isArray(profilePayload.data) && profilePayload.data.length === 1 ? profilePayload.data[0] : profilePayload;
  const exactProfileId = profileText.match(/"user_id"\s*:\s*"?(\d+)"?/);
  if (exactProfileId && !profilePayload.error) profile.user_id = exactProfileId[1];
  if (!profileResponse.ok || !(profile.user_id || profile.id)) {
    const metaError = profilePayload.error || profile.error;
    const details = metaError?.code ? ` (Meta ${metaError.code}${metaError.error_subcode ? '/' + metaError.error_subcode : ''})` : '';
    throw userError('Consulta do perfil Instagram: ' + (metaError?.message || 'Não foi possível validar a conta profissional.') + details, profileResponse.ok ? 400 : profileResponse.status);
  }
  if (account.expectedUsername && account.expectedUsername.toLowerCase() !== String(profile.username || '').toLowerCase()) {
    throw userError(`Você autorizou @${profile.username}, mas o convite é para @${account.expectedUsername}.`, 409);
  }
  await saveVercelEnv(account.accessTokenEnv, accessToken);
  await saveVercelEnv(account.userIdEnv, String(profile.user_id || profile.id));
  await saveInstagramGithubSecrets(account, accessToken, profile.user_id || profile.id);
  await markInstagramOnboardingConnected(account.account, profile);
  await redeployVercelProduction();
  return profile;
}

function threadsStateSecret() {
  return process.env.ADMIN_SESSION_SECRET || process.env.ADMIN_PASSWORD || '';
}

function createThreadsState(accountKey) {
  const payload = Buffer.from(JSON.stringify({ account: accountKey, expiresAt: Date.now() + 15 * 60 * 1000 })).toString('base64url');
  const signature = createHmac('sha256', threadsStateSecret()).update(payload).digest('base64url');
  return `${payload}.${signature}`;
}

function verifyThreadsState(value) {
  const [payload, signature] = String(value || '').split('.');
  if (!payload || !signature || !threadsStateSecret()) throw userError('Estado OAuth do Threads invalido.', 400);
  const expected = createHmac('sha256', threadsStateSecret()).update(payload).digest('base64url');
  const left = Buffer.from(signature);
  const right = Buffer.from(expected);
  if (left.length !== right.length || !timingSafeEqual(left, right)) throw userError('Assinatura OAuth do Threads invalida.', 400);
  const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
  if (!decoded.account || Number(decoded.expiresAt) < Date.now()) throw userError('Autorização do Threads expirou. Inicie novamente.', 400);
  return decoded;
}

async function completeThreadsOAuth(req, account, code) {
  const appId = String(process.env.THREADS_APP_ID || '').trim();
  const appSecret = String(process.env.THREADS_APP_SECRET || '').trim();
  if (!appId || !appSecret) throw userError('Configure THREADS_APP_ID e THREADS_APP_SECRET antes de conectar.', 503);
  const redirectUri = threadsRedirectUri(req);
  const shortResponse = await fetch('https://graph.threads.net/oauth/access_token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: appId, client_secret: appSecret, grant_type: 'authorization_code', redirect_uri: redirectUri, code })
  });
  const shortPayload = await shortResponse.json().catch(() => ({}));
  if (!shortResponse.ok || !shortPayload.access_token) throw userError(shortPayload.error_message || shortPayload.error?.message || 'Threads recusou o código OAuth.', shortResponse.status);
  const longUrl = new URL('https://graph.threads.net/access_token');
  longUrl.searchParams.set('grant_type', 'th_exchange_token');
  longUrl.searchParams.set('client_secret', appSecret);
  longUrl.searchParams.set('access_token', shortPayload.access_token);
  const longResponse = await fetch(longUrl);
  const longPayload = await longResponse.json().catch(() => ({}));
  const accessToken = longResponse.ok && longPayload.access_token ? longPayload.access_token : shortPayload.access_token;
  const profileResponse = await fetch(`https://graph.threads.net/v1.0/me?fields=id,username&access_token=${encodeURIComponent(accessToken)}`);
  const profile = await profileResponse.json().catch(() => ({}));
  if (!profileResponse.ok || !profile.id) throw userError(profile.error?.message || 'Não foi possível validar o perfil do Threads.', profileResponse.status);
  const prefix = account.accessTokenEnv.replace(/_INSTAGRAM_ACCESS_TOKEN$/, '');
  await saveVercelEnv(`${prefix}_THREADS_ACCESS_TOKEN`, accessToken);
  await saveVercelEnv(`${prefix}_THREADS_USER_ID`, String(profile.id));
  await redeployVercelProduction();
  return profile;
}

async function publishThreadsTest(account, text) {
  const cleanText = String(text || '').trim();
  const characterCount = Array.from(cleanText).length;
  if (!cleanText) throw userError('O texto de teste do Threads está vazio.');
  if (characterCount > 470) throw userError(`Texto bloqueado com ${characterCount} caracteres. O sistema permite no máximo 470 para manter margem segura.`);
  const prefix = account.accessTokenEnv.replace(/_INSTAGRAM_ACCESS_TOKEN$/, '');
  const accessToken = String(process.env[`${prefix}_THREADS_ACCESS_TOKEN`] || '').trim();
  const userId = String(process.env[`${prefix}_THREADS_USER_ID`] || '').trim();
  if (!accessToken || !userId) throw userError('Conecte a conta do Threads antes de publicar o teste.', 409);
  const createResponse = await fetch(`https://graph.threads.net/v1.0/${encodeURIComponent(userId)}/threads`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ media_type: 'TEXT', text: cleanText, access_token: accessToken })
  });
  const container = await createResponse.json().catch(() => ({}));
  if (!createResponse.ok || !container.id) throw userError(container.error?.message || `Threads recusou a criação: HTTP ${createResponse.status}.`, createResponse.status);
  const publishResponse = await fetch(`https://graph.threads.net/v1.0/${encodeURIComponent(userId)}/threads_publish`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ creation_id: String(container.id), access_token: accessToken })
  });
  const published = await publishResponse.json().catch(() => ({}));
  if (!publishResponse.ok || !published.id) throw userError(published.error?.message || `Threads recusou a publicação: HTTP ${publishResponse.status}.`, publishResponse.status);
  const detailsResponse = await fetch(`https://graph.threads.net/v1.0/${encodeURIComponent(published.id)}?fields=id,permalink,username,timestamp&access_token=${encodeURIComponent(accessToken)}`);
  const details = await detailsResponse.json().catch(() => ({}));
  return {
    ok: true,
    threadId: String(published.id),
    permalink: details.permalink || null,
    username: details.username || null,
    timestamp: details.timestamp || new Date().toISOString(),
    characterCount,
    message: `Teste publicado no Threads com ${characterCount} caracteres.`
  };
}

export default async function handler(req, res) {
  if (req.query?.pinterest === '1') return pinterestHandler(req, res);
  if (req.query?.licensedMedia === '1') return licensedMediaHandler(req, res);
  if (req.query?.claudeControl === "1") return claudeControlHandler(req, res);
  if (req.method === 'POST') {
    try {
      const { body, raw } = await readBody(req);
      if (String(req.query?.instagram || '') === 'webhook') {
        const result = await handleInstagramWebhook(body, raw, req.headers['x-hub-signature-256'] || '', req);
        res.setHeader('cache-control', 'no-store');
        res.status(200).json({ received: true, ...result });
        return;
      }
      if (String(req.query?.billing || '') === 'webhook') {
        const result = await handleStripeWebhook(raw, req.headers['stripe-signature'] || '');
        res.setHeader('cache-control', 'no-store');
        res.status(200).json({ received: true, ...result });
        return;
      }
      if (body.action === 'login') {
        const email = String(body.email || '').trim();
        const password = String(body.password || '');
        if (!validateLogin(email, password)) {
          res.status(401).json({ error: 'Email ou senha invalidos.' });
          return;
        }
        res.setHeader('Set-Cookie', createSessionCookie(email));
        res.setHeader('cache-control', 'no-store');
        res.status(200).json({ ok: true, authenticated: true, email });
        return;
      }
      if (body.action === 'logout') {
        res.setHeader('Set-Cookie', clearSessionCookie());
        res.setHeader('cache-control', 'no-store');
        res.status(200).json({ ok: true, authenticated: false });
        return;
      }
      const session = getSession(req);
      if (!session) {
        res.status(401).json({ error: 'Login admin obrigatorio.' });
        return;
      }
      if (body.action === 'load-growth-plan' || body.action === 'save-growth-plan') {
        const accounts = await readConfigGroups(ACCOUNTS_FILE_PATH, ACCOUNTS_PATH);
        const account = requireConfiguredAccount(accounts, String(body.account || ''));
        if (!canAccessAccount(session, account)) throw userError('Seu usuário não pode acessar esta conta.', 403);
        const file = await readGithubConfig(GROWTH_FILE);
        let record = file.data.find(item => item.account === account.account) || null;
        if (body.action === 'save-growth-plan') {
          const result = updateGrowthRecord(file.data, account.account, body.plan, body.revision);
          await writeGithubConfig(GROWTH_FILE, result.records, file.sha, `Update growth plan ${account.account}`);
          record = result.record;
        }
        res.setHeader('cache-control', 'no-store');
        let evidence = null, evidenceError = null;
        if (body.action === 'load-growth-plan' && educationEnabled(account)) {
          try {
            const insights = await loadPerformanceInsights();
            const comparisonStart = normalizeGrowthPlan({startDate:body.comparisonStartDate || recentComparisonStartDate()}).startDate;
            const samples = insights.stored.accounts?.[account.account]?.samples || [];
            const summary = educationEvidence(samples, comparisonStart, insights.stored.updatedAt);
            let history = [];
            try { history = (await readGithubConfig(PUBLICATION_HISTORY_FILE_PATH)).data[account.account] || []; } catch { history = readJson(PUBLICATION_HISTORY_PATH)[account.account] || []; }
            const diagnostics = educationCollectionDiagnostics(samples, history);
            const {observations, ...report} = summary;
            evidence = { ...report, diagnostics, live: insights.live, dataSource: insights.dataSource, learning: educationLearningModel(insights.stored.accounts?.[account.account]?.samples || [], insights.live ? insights.stored.updatedAt : null) };
          } catch { evidenceError = 'Coletas automáticas indisponíveis nesta consulta. Seu plano continua acessível.'; }
        }
        res.status(200).json({ record, evidence, evidenceError, strategy: account.educationStrategy || null, scheduleCount: account.scheduleUtc?.length || 0 });
        return;
      }
      if (body.action === 'validate-access') {
        const key = String(body.key || '').trim();
        const accounts = await readConfigGroups(ACCOUNTS_FILE_PATH, ACCOUNTS_PATH);
        if (!canManageSecret(session, key, accounts)) {
          throw userError('Seu usuario so pode validar acessos das proprias contas.', 403);
        }
        const result = await validateAccessValue(
          key,
          String(body.value || ''),
          body.companion || {}
        );
        res.setHeader('cache-control', 'no-store');
        res.status(200).json(result);
        return;
      }
      if (body.action === 'save-access') {
        const key = String(body.key || '').trim();
        const accounts = await readConfigGroups(ACCOUNTS_FILE_PATH, ACCOUNTS_PATH);
        if (!canManageSecret(session, key, accounts)) {
          throw userError('Seu usuario so pode salvar acessos das proprias contas.', 403);
        }
        const value = String(body.value || '');
        const validation = await validateAccessValue(key, value, body.companion || {});
        const saved = await saveVercelEnv(key, value);
        res.setHeader('cache-control', 'no-store');
        res.status(200).json({
          ok: true,
          validation,
          ...saved,
          secrets: secretStatuses()
        });
        return;
      }
      if (body.action === 'create-account') {
        const result = await createAccountConfig(body, session, req);
        res.setHeader('cache-control', 'no-store');
        res.status(200).json(result);
        return;
      }
      if (body.action === 'test-instagram-account') {
        const accounts = await readConfigGroups(ACCOUNTS_FILE_PATH, ACCOUNTS_PATH);
        const account = requireConfiguredAccount(accounts, String(body.account || ''));
        if (!canAccessAccount(session, account)) throw userError('Seu usuário não pode testar esta conta.', 403);
        const result = await testInstagramAccountConnection(account);
        res.setHeader('cache-control', 'no-store');
        res.status(200).json(result);
        return;
      }
      if (body.action === 'create-onboarding-invite') {
        const accounts = await readConfigGroups(ACCOUNTS_FILE_PATH, ACCOUNTS_PATH);
        const account = requireConfiguredAccount(accounts, String(body.account || ''));
        if (!canAccessAccount(session, account)) throw userError('Seu usuário não pode gerar convite para esta conta.', 403);
        const token = createSignedOnboardingToken({ account: account.account, email: account.clientProfile?.email || '' });
        res.setHeader('cache-control', 'no-store');
        res.status(200).json({
          ok: true,
          inviteUrl: `${publicBaseUrl(req)}/ativar?token=${encodeURIComponent(token)}`,
          expiresInHours: 48,
          message: 'Convite seguro criado. Ele expira em 48 horas.'
        });
        return;
      }
      if (body.action === 'create-stripe-checkout') {
        const result = await createStripeCheckout(body, session, req);
        res.setHeader('cache-control', 'no-store');
        res.status(200).json(result);
        return;
      }
      if (body.action === 'update-account-profile') {
        const result = await updateAccountProfile(body, session);
        res.setHeader('cache-control', 'no-store');
        res.status(200).json(result);
        return;
      }
      if (body.action === 'update-posting-logic') {
        const result = await updatePostingLogic(body, session);
        res.setHeader('cache-control', 'no-store');
        res.status(200).json(result);
        return;
      }
      if (body.action === 'update-bottini-voice') {
        const result = await updateBottiniVoice(body, session);
        res.setHeader('cache-control', 'no-store');
        res.status(200).json(result);
        return;
      }
      if (body.action === 'update-client-status') {
        const result = await updateClientStatus(body, session);
        res.setHeader('cache-control', 'no-store');
        res.status(200).json(result);
        return;
      }
      if (body.action === 'update-weekly-programs') {
        const result = await updateWeeklyPrograms(body, session);
        res.setHeader('cache-control', 'no-store');
        res.status(200).json(result);
        return;
      }
      if (body.action === 'update-bio-page') {
        const result = await updateBioPage(body, session);
        res.setHeader('cache-control', 'no-store');
        res.status(200).json(result);
        return;
      }
      if (body.action === 'update-business-inbox') {
        const result = await updateBusinessInbox(body, session);
        res.setHeader('cache-control', 'no-store'); res.status(200).json(result); return;
      }
      if (body.action === 'update-direct-automation') {
        const result = await updateDirectAutomation(body, session);
        res.setHeader('cache-control', 'no-store'); res.status(200).json(result); return;
      }
      if (body.action === 'upload-direct-material') {
        const result = await uploadDirectMaterial(body, session);
        res.setHeader('cache-control', 'no-store'); res.status(200).json(result); return;
      }
      if (body.action === 'upload-brand-document') {
        const result = await uploadBrandDocument(body, session);
        res.setHeader('cache-control', 'no-store');
        res.status(200).json(result);
        return;
      }
      if (body.action === 'redeploy-vercel') {
        const result = await redeployVercelProduction();
        res.setHeader('cache-control', 'no-store');
        res.status(200).json(result);
        return;
      }
      if (body.action === 'force-watchdog') {
        const result = await forceInstagramWatchdog(session);
        res.setHeader('cache-control', 'no-store');
        res.status(200).json(result);
        return;
      }
      if (body.action === 'publish-threads-test') {
        const accounts = await readConfigGroups(ACCOUNTS_FILE_PATH, ACCOUNTS_PATH);
        const account = requireConfiguredAccount(accounts, String(body.account || 'cliente-x'));
        if (!canAccessAccount(session, account)) throw userError('Seu usuário não pode publicar nesta conta.', 403);
        const defaultText = 'Automação boa não começa pela ferramenta. Começa por uma tarefa repetitiva, um resultado esperado e alguém responsável por revisar as exceções.\n\nEscolha um processo que consome tempo da sua equipe. Meça antes, automatize uma etapa e compare o resultado.\n\nQual tarefa você automatizaria primeiro?\n\n#automação #inteligênciaartificial #negócios';
        const result = await publishThreadsTest(account, body.text || defaultText);
        res.setHeader('cache-control', 'no-store');
        res.status(200).json(result);
        return;
      }
      if (body.action === 'create-user') {
        if (!isOwner(session)) throw userError('Apenas o admin principal pode criar usuarios.', 403);
        const accounts = await readConfigGroups(ACCOUNTS_FILE_PATH, ACCOUNTS_PATH);
        const result = await createPanelUser(body, accounts);
        res.setHeader('cache-control', 'no-store');
        res.status(200).json(result);
        return;
      }
      if (body.action === 'update-user') {
        if (!isOwner(session)) throw userError('Apenas o admin principal pode alterar usuarios.', 403);
        const accounts = await readConfigGroups(ACCOUNTS_FILE_PATH, ACCOUNTS_PATH);
        const result = await updatePanelUser(body, accounts);
        res.setHeader('cache-control', 'no-store');
        res.status(200).json(result);
        return;
      }
      res.status(400).json({ error: 'Acao invalida.' });
    } catch (error) {
      res.status(error.statusCode || 500).json({ error: error.message });
    }
    return;
  }

  if (req.method !== 'GET') {
    res.status(405).json({ error: 'Metodo nao permitido.' });
    return;
  }

  if (String(req.query?.instagram || '') === 'webhook') {
    const mode = String(req.query?.['hub.mode'] || '');
    const token = String(req.query?.['hub.verify_token'] || '');
    const challenge = String(req.query?.['hub.challenge'] || '');
    const expected = String(process.env.INSTAGRAM_WEBHOOK_VERIFY_TOKEN || '').trim();
    if (mode === 'subscribe' && expected && secureEqualText(token, expected)) {
      res.setHeader('content-type', 'text/plain');
      res.status(200).send(challenge);
    } else {
      res.status(403).json({ error: 'Token de verificacao do webhook invalido.' });
    }
    return;
  }

  if (String(req.query?.bio || '') === 'public') {
    const bioPage = await readBioPage();
    res.setHeader('cache-control', 'public, max-age=60, stale-while-revalidate=300');
    res.status(200).json({ bioPage });
    return;
  }

  if (String(req.query?.instagram || '') === 'invite') {
    try {
      const invite = verifySignedOnboardingToken(req.query?.token);
      const account = await onboardingAccount(invite.account);
      if (invite.email && account.clientProfile?.email && invite.email !== account.clientProfile.email) {
        throw userError('Este convite não pertence mais ao cadastro atual.', 403);
      }
      res.setHeader('cache-control', 'no-store');
      res.status(200).json({ ok: true, invitation: publicOnboardingAccount(account), expiresAt: invite.expiresAt });
    } catch (error) {
      res.setHeader('cache-control', 'no-store');
      res.status(error.statusCode || 400).json({ error: error.message });
    }
    return;
  }

  if (String(req.query?.instagram || '') === 'connect') {
    try {
      const token = String(req.query?.token || '');
      const invite = verifySignedOnboardingToken(token);
      const account = await onboardingAccount(invite.account);
      const appId = String(process.env.INSTAGRAM_APP_ID || '').trim();
      if (!appId || !process.env.INSTAGRAM_APP_SECRET) throw userError('A conexão com a Meta ainda não foi configurada pelo administrador.', 503);
      if (publicOnboardingAccount(account).connected) {
        res.redirect(302, `/ativar?token=${encodeURIComponent(token)}&instagram=connected`);
        return;
      }
      const authorize = new URL('https://www.instagram.com/oauth/authorize');
      authorize.searchParams.set('client_id', appId);
      authorize.searchParams.set('redirect_uri', instagramRedirectUri(req));
      authorize.searchParams.set('scope', account.contentProfile?.curatedOnly
        ? 'instagram_business_basic,instagram_business_content_publish'
        : 'instagram_business_basic,instagram_business_content_publish,instagram_business_manage_comments,instagram_business_manage_messages');
      authorize.searchParams.set('response_type', 'code');
      authorize.searchParams.set('state', token);
      authorize.searchParams.set('enable_fb_login', 'false');
      if (req.query?.switch_account === '1') authorize.searchParams.set('force_reauth', 'true');
      res.redirect(302, authorize.toString());
    } catch (error) {
      res.redirect(302, `/ativar?instagram=error&message=${encodeURIComponent(error.message)}`);
    }
    return;
  }

  // Instagram may return code/state without preserving the redirect query.
  // The signed, expiring invite is still verified before any token exchange.
  const implicitInstagramCallback = !req.query?.instagram && !req.query?.threads && req.query?.state && (req.query?.code || req.query?.error);
  if (String(req.query?.instagram || '') === 'callback' || implicitInstagramCallback) {
    const token = String(req.query?.state || '');
    try {
      if (req.query?.error) throw userError(String(req.query.error_description || req.query.error));
      const invite = verifySignedOnboardingToken(token);
      const account = await onboardingAccount(invite.account);
      await completeInstagramOAuth(req, account, String(req.query?.code || ''));
      res.redirect(302, `/ativar?token=${encodeURIComponent(token)}&instagram=connected`);
    } catch (error) {
      const tokenParam = token ? `&token=${encodeURIComponent(token)}` : '';
      res.redirect(302, `/ativar?instagram=error&message=${encodeURIComponent(error.message)}${tokenParam}`);
    }
    return;
  }

  if (String(req.query?.threads || '') === 'connect') {
    try {
      const session = getSession(req);
      if (!session) throw userError('Faça login no painel antes de conectar o Threads.', 401);
      const accounts = await readConfigGroups(ACCOUNTS_FILE_PATH, ACCOUNTS_PATH);
      const account = requireConfiguredAccount(accounts, String(req.query?.account || 'cliente-x'));
      if (!canAccessAccount(session, account)) throw userError('Seu usuário não pode conectar esta conta.', 403);
      const appId = String(process.env.THREADS_APP_ID || '').trim();
      if (!appId || !process.env.THREADS_APP_SECRET) throw userError('Cadastre THREADS_APP_ID e THREADS_APP_SECRET em Acessos conectados e faça o redeploy.', 503);
      const authorize = new URL('https://threads.net/oauth/authorize');
      authorize.searchParams.set('client_id', appId);
      authorize.searchParams.set('redirect_uri', threadsRedirectUri(req));
      authorize.searchParams.set('scope', 'threads_basic,threads_content_publish');
      authorize.searchParams.set('response_type', 'code');
      authorize.searchParams.set('state', createThreadsState(account.account));
      res.redirect(302, authorize.toString());
    } catch (error) {
      res.redirect(302, `/?threads=error&message=${encodeURIComponent(error.message)}`);
    }
    return;
  }

  if (String(req.query?.threads || '') === 'callback') {
    try {
      const session = getSession(req);
      if (!session) throw userError('Sua sessão expirou. Entre novamente e conecte o Threads.', 401);
      if (req.query?.error) throw userError(String(req.query.error_description || req.query.error));
      const state = verifyThreadsState(req.query?.state);
      const accounts = await readConfigGroups(ACCOUNTS_FILE_PATH, ACCOUNTS_PATH);
      const account = requireConfiguredAccount(accounts, state.account);
      if (!canAccessAccount(session, account)) throw userError('Seu usuário não pode conectar esta conta.', 403);
      const profile = await completeThreadsOAuth(req, account, String(req.query?.code || ''));
      res.redirect(302, `/?threads=connected&username=${encodeURIComponent(profile.username || profile.id)}`);
    } catch (error) {
      res.redirect(302, `/?threads=error&message=${encodeURIComponent(error.message)}`);
    }
    return;
  }

  const session = getSession(req);
  if (req.query?.status === '1' && !session) {
    res.status(401).json({ error: 'Login admin obrigatorio.' });
    return;
  }
  const accounts = await readConfigGroups(ACCOUNTS_FILE_PATH, ACCOUNTS_PATH);
  const allowedAccounts = session && !isOwner(session)
    ? accounts.filter((item) => canAccessAccount(session, item))
    : accounts;
  if (session && !allowedAccounts.length) {
    res.setHeader('cache-control', 'no-store');
    res.status(200).json({
      account: null,
      accounts: [],
      selectedAccount: null,
      activeVersion: {
        ...ACTIVE_VERSION,
        currentCommit: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) || ACTIVE_VERSION.stableCommit,
        currentCommitFull: process.env.VERCEL_GIT_COMMIT_SHA || ACTIVE_VERSION.stableCommit,
        currentCommitUrl: process.env.VERCEL_GIT_COMMIT_SHA
          ? `https://github.com/${OWNER}/${REPO}/commit/${process.env.VERCEL_GIT_COMMIT_SHA}`
          : ACTIVE_VERSION.stableCommitUrl
      },
      session: {
        authenticated: true,
        email: session.email,
        role: session.role,
        accounts: session.accounts || [],
        adminConfigured: hasAdminConfig(),
        adminEmail: configuredAdminEmail() || null
      },
      users: [],
      maintenance: MAINTENANCE,
      watchdogErrors: [],
      accessConfig: [],
      secrets: [],
      scheduleBrt: [],
      dailyPlan: [],
      tomorrowPreview: { date: tomorrowSaoPaulo(), items: [] },
      weeklyPrograms: [],
      packs: [],
      packCount: 0,
      uniqueCaptions: 0,
      scheduledPosts: [],
      latestResult: null,
      latestFailure: null
    });
    return;
  }

  let accountKey = accountFromQuery(req);
  if (session && !canAccessAccount(session, accounts.find((item) => item.account === accountKey) || accountKey)) {
    accountKey = allowedAccounts[0]?.account || accountKey;
  }
  if (req.query?.status === '1') {
    requireConfiguredAccount(allowedAccounts, accountKey);
    const [errors, history, publicationMonitor, facebookPublications] = await Promise.all([
      readWatchdogErrors(), readConfigGroups(PUBLICATION_HISTORY_FILE_PATH, PUBLICATION_HISTORY_PATH),
      accountKey === 'cliente-x' ? readPublicationMonitor() : null,
      accountKey === 'cliente-x' ? loadFacebookPublications(() => githubJson(
        `contents/${FACEBOOK_HISTORY_PATH}?ref=main`,
        { headers: { accept: 'application/vnd.github.raw+json' }, signal: AbortSignal.timeout(5000) }
      )) : null
    ]);
    res.setHeader('cache-control', 'no-store');
    res.status(200).json({
      checkedAt: new Date().toISOString(), selectedAccount: accountKey, publicationMonitor, facebookPublications,
      watchdogErrors: errors.filter(item => !item.account || item.account === accountKey).slice(-10).reverse(),
      calendarPublications: (history[accountKey] || []).filter(item => item.mediaId && item.publishedAt).map(item => ({
        date: brtDateAndTime(item.publishedAt).date, title: item.coverTitle || 'Publicado',
        permalink: item.permalink || '', mediaId: item.mediaId, storyMediaId: item.storyMediaId || ''
      })),
      accounts: allowedAccounts.map(item => ({ account: item.account, brandName: item.brandName,
        expectedUsername: item.expectedUsername, clientProfile: item.clientProfile || null,
        onboarding: item.onboarding || null,
        credentialConfigured: Boolean(process.env[item.accessTokenEnv] && process.env[item.userIdEnv])
      }))
    });
    return;
  }
  const content = await readConfigGroups(CONTENT_FILE_PATH, CONTENT_PATH);
  const account = requireConfiguredAccount(allowedAccounts, accountKey);
  const accountSummaries = allowedAccounts.map((item) => ({
    account: item.account,
    expectedUsername: item.expectedUsername,
    brandName: item.brandName,
    footerText: item.footerText,
    clientProfile: item.clientProfile || null,
    onboarding: item.onboarding || null,
    credentialConfigured: Boolean(process.env[item.accessTokenEnv] && process.env[item.userIdEnv])
  }));
  const group = content.find((item) => item.account === accountKey);
  const scheduledGroups = await readScheduledGroups();
  const weeklyProgramGroups = await readWeeklyProgramGroups();
  const bioPage = await readBioPage();
  const directAutomationGroups = await readDirectAutomationGroups();
  const watchdogErrors = await readWatchdogErrors();
  let publishedSlots = [];
  let publicationHistory = { entries: [] };
  try {
    const [publishedSlotsFile, publicationHistoryFile] = await Promise.all([
      readGithubConfig(PUBLISHED_SLOTS_FILE_PATH),
      readGithubConfig(PUBLICATION_HISTORY_FILE_PATH)
    ]);
    publishedSlots = publishedSlotsFile.data;
    publicationHistory = publicationHistoryFile.data;
  } catch {
    publishedSlots = readJson(PUBLISHED_SLOTS_PATH);
    publicationHistory = readJson(PUBLICATION_HISTORY_PATH);
  }
  const scheduledGroup = scheduledGroups.find((item) => item.account === accountKey);
  const weeklyProgramGroup = weeklyProgramGroups.find((item) => item.account === accountKey);
  const directAutomationGroup = directAutomationGroups.find((item) => item.account === accountKey);
  const packs = group?.packs || [];
  const readyPacks = visualReadyPacks(packs, account);
  const scheduleBrt = account?.scheduleUtc?.map(cronToBrtTime) || [];
  const scheduledPosts = adminEditorialQueue(scheduledGroup?.posts || []);
  const weeklyPrograms = weeklyProgramGroup?.programs || [];
  let plan = [];
  try {
    plan = await publisherDailyPlan(accountKey, todaySaoPaulo(), account, publicationHistory[accountKey] || []);
  } catch {
    plan = editorialDailyPlan(scheduleBrt, account, readyPacks, scheduledPosts);
  }
  if (!plan.length) plan = dailyPlan(scheduleBrt, readyPacks, scheduledPosts);
  plan = mergeProgramItems(plan, weeklyPrograms);
  plan = synchronizeDailyPlan(plan, publishedSlots, publicationHistory, accountKey, todaySaoPaulo());
  const tomorrowDate = tomorrowSaoPaulo();
  let tomorrowPlan = [];
  try {
    tomorrowPlan = await publisherDailyPlan(accountKey, tomorrowDate, account, publicationHistory[accountKey] || []);
  } catch {
    tomorrowPlan = editorialDailyPlan(scheduleBrt, account, readyPacks, scheduledPosts, tomorrowDate);
  }
  tomorrowPlan = mergeProgramItems(tomorrowPlan, weeklyPrograms, tomorrowDate);
  let biblicalResearch = null;
  let biblicalImageDiscovery = null;
  let biblicalSceneAutomation = null;
  let biblicalSceneReplenishment = null;
  let editorialApiReview = null;
  try {
    const review = (await readGithubConfig('automation/instagram-template/config/editorial-api-validation.json')).data;
    const entry = review.entries?.find(item => item.account === accountKey);
    editorialApiReview = {
      account: accountKey, health: review.health || 'awaiting_review',
      regression: review.regression ? { passed: review.regression.passed, checkedAt: review.regression.checkedAt, passedCases: review.regression.cases?.filter(c => c.passed).length || 0, totalCases: review.regression.cases?.length || 0 } : null,
      report: entry ? { account: entry.account, checkedAt: entry.checkedAt, status: entry.status, summary: entry.summary, findings: entry.findings, nextSteps: entry.nextSteps } : null
    };
  } catch { editorialApiReview = null; }
  if (accountKey === 'sabedoria-kids') {
    try { biblicalResearch = (await readGithubConfig('automation/instagram-template/config/sabedoria-kids-sources.json')).data; } catch { biblicalResearch = null; }
    try { biblicalImageDiscovery = (await readGithubConfig('automation/instagram-template/config/kids-image-discovery.json')).data; } catch { biblicalImageDiscovery = null; }
    try { biblicalSceneAutomation = (await readGithubConfig('automation/instagram-template/config/kids-scene-automation.json')).data; } catch { biblicalSceneAutomation = null; }
    try { biblicalSceneReplenishment = (await readGithubConfig('automation/instagram-template/config/kids-scene-replenishment.json')).data; } catch { biblicalSceneReplenishment = null; }
  }
  const radarConfig = radarConfigForAccount(account);
  const radarHealth = await loadRadarCollectionHealth(radarConfig, accountKey);
  // O Radar escolhe a pauta definitiva somente no disparo. Sincronizar a
  // data futura remove títulos provisórios que reapareciam deslocados do dia
  // atual e evita apresentar previsão editorial como conteúdo confirmado.
  tomorrowPlan = synchronizeDailyPlan(tomorrowPlan, publishedSlots, publicationHistory, accountKey, tomorrowDate);

  if (account?.contentProfile?.curatedOnly) {
    const labelCurated = item => item.type === 'automatic' && item.status !== 'published'
      ? { ...item, title: 'Conteúdo bíblico do acervo será selecionado no disparo', caption: 'A seleção respeita o histórico e a disponibilidade de pautas preparadas. A pesquisa de sites fornece sugestões para desenvolver.' } : item;
    plan = plan.map(labelCurated);
    tomorrowPlan = tomorrowPlan.map(labelCurated);
  }
  res.setHeader('cache-control', 'no-store');
  res.status(200).json({
    account,
    accounts: accountSummaries,
    selectedAccount: accountKey,
    activeVersion: {
      ...ACTIVE_VERSION,
      currentCommit: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) || ACTIVE_VERSION.stableCommit,
      currentCommitFull: process.env.VERCEL_GIT_COMMIT_SHA || ACTIVE_VERSION.stableCommit,
      currentCommitUrl: process.env.VERCEL_GIT_COMMIT_SHA
        ? `https://github.com/${OWNER}/${REPO}/commit/${process.env.VERCEL_GIT_COMMIT_SHA}`
        : ACTIVE_VERSION.stableCommitUrl
    },
    session: {
      authenticated: Boolean(session),
      email: session?.email || null,
      role: session?.role || null,
      accounts: session?.accounts || [],
      adminConfigured: hasAdminConfig(),
      adminEmail: configuredAdminEmail() || null
    },
    users: session && isOwner(session) ? publicUsers() : [],
    maintenance: MAINTENANCE,
    checkedAt: new Date().toISOString(),
    watchdogErrors: watchdogErrors.filter((item) => !item.account || item.account === accountKey).slice(-10).reverse(),
    accessConfig: accessConfigForAccount(account),
    secrets: session ? secretStatuses(accounts) : [],
    scheduleBrt,
    biblicalResearch,
    biblicalImageDiscovery,
    biblicalSceneAutomation,
    biblicalSceneReplenishment,
    editorialApiReview,
    visualReadiness: { required: requiresBibleIllustrations(account), ...illustratedStockSummary(packs,readyPacks,publicationHistory[accountKey]||[]),target:biblicalSceneReplenishment?.policy?.readyStockTarget||null },
    calendarPublications: (publicationHistory[accountKey] || [])
      .filter(entry => entry.mediaId && entry.publishedAt)
      .map(entry => ({ date: brtDateAndTime(entry.publishedAt).date, title: entry.coverTitle || 'Publicado', permalink: entry.permalink || '', mediaId: entry.mediaId, storyMediaId: entry.storyMediaId || '' })),
    dailyPlan: plan,
    tomorrowPreview: {
      date: tomorrowDate,
      items: tomorrowPlan,
      reviewedAt: new Date().toISOString()
    },
    editorialRadar: {
      ...radarHealth,
      maxAgeDays: radarConfig.maxAgeDays,
      sources: radarConfig.sources,
      keywords: radarConfig.keywords,
      safeguards: [
        'Aceitar somente conteúdo publicado no site ou feed oficial da organização.',
        'Registrar fonte, link original e data em cada pauta.',
        'Traduzir e resumir sem inventar números, resultados ou declarações.',
        'Bloquear pautas sem origem identificável e revisar alegações sensíveis antes da publicação.'
      ]
    },
    weeklyPrograms,
    bioPage,
    businessInbox: accountKey === 'cliente-x' ? businessInboxSettings(directAutomationGroup) : null,
    directAutomation: {
      ...(directAutomationGroup || { account: accountKey, automation: null, automations: [], deliveries: [] }),
      connected: directAutomationConnected(account)
    },
    packs,
    packCount: packs.length,
    uniqueCaptions: new Set(packs.map((pack) => normalizeCaption(pack.caption))).size,
    scheduledPosts,
    latestResult: null,
    latestFailure: null
  });
}
