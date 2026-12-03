const { format, parseISO, differenceInDays, differenceInMonths, differenceInYears } = require('date-fns');
const { ptBR } = require('date-fns/locale');

// Formatar data
function formatDate(date, pattern = 'dd/MM/yyyy') {
  if (!date) return '-';
  const d = typeof date === 'string' ? parseISO(date) : date;
  return format(d, pattern, { locale: ptBR });
}

function formatDateTime(date) {
  return formatDate(date, "dd/MM/yyyy 'às' HH:mm");
}

function formatDateRelative(date) {
  if (!date) return '-';
  const d = typeof date === 'string' ? parseISO(date) : date;
  const now = new Date();
  const days = differenceInDays(now, d);

  if (days === 0) return 'Hoje';
  if (days === 1) return 'Ontem';
  if (days < 7) return `${days} dias atras`;
  if (days < 30) return `${Math.floor(days / 7)} semanas atras`;

  const months = differenceInMonths(now, d);
  if (months < 12) return `${months} meses atras`;

  const years = differenceInYears(now, d);
  return `${years} ano${years > 1 ? 's' : ''} atras`;
}

// Formatar moeda
function formatMoney(value) {
  if (value === null || value === undefined) return 'R$ 0,00';
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(value);
}

// Formatar CPF
function formatCPF(cpf) {
  if (!cpf) return '';
  const clean = cpf.replace(/\D/g, '');
  return clean.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4');
}

// Formatar telefone
function formatPhone(phone) {
  if (!phone) return '';
  const clean = phone.replace(/\D/g, '');
  if (clean.length === 11) {
    return clean.replace(/(\d{2})(\d{5})(\d{4})/, '($1) $2-$3');
  }
  return clean.replace(/(\d{2})(\d{4})(\d{4})/, '($1) $2-$3');
}

// Tempo de casa
function memberTime(joinedAt) {
  if (!joinedAt) return 'Novo';
  const d = typeof joinedAt === 'string' ? parseISO(joinedAt) : joinedAt;
  const now = new Date();
  const years = differenceInYears(now, d);
  const months = differenceInMonths(now, d) % 12;

  if (years > 0) return `${years}a ${months}m`;
  if (months > 0) return `${months} meses`;
  const days = differenceInDays(now, d);
  return `${days} dias`;
}

// Badge de tempo de casa
function memberBadge(joinedAt) {
  if (!joinedAt) return null;
  const d = typeof joinedAt === 'string' ? parseISO(joinedAt) : joinedAt;
  const years = differenceInYears(new Date(), d);

  if (years >= 10) return { name: 'Lenda', icon: 'crown', color: '#FFD700' };
  if (years >= 5) return { name: 'Veterano', icon: 'shield', color: '#CC0000' };
  if (years >= 3) return { name: 'Fiel', icon: 'star', color: '#C0C0C0' };
  if (years >= 1) return { name: 'Irmaos', icon: 'heart', color: '#CD7F32' };
  return null;
}

// Status de pagamento
function paymentStatusLabel(status) {
  const labels = {
    pendente: { text: 'Pendente', class: 'status-warning' },
    pago: { text: 'Pago', class: 'status-success' },
    atrasado: { text: 'Atrasado', class: 'status-danger' },
    cancelado: { text: 'Cancelado', class: 'status-muted' },
    estornado: { text: 'Estornado', class: 'status-info' },
  };
  return labels[status] || { text: status, class: 'status-muted' };
}

// Status de membro
function memberStatusLabel(status) {
  const labels = {
    interessado: { text: 'Interessado', class: 'status-info' },
    convidado: { text: 'Convidado', class: 'status-info' },
    prospect: { text: 'Prospect', class: 'status-warning' },
    membro: { text: 'Membro', class: 'status-success' },
    suspenso: { text: 'Suspenso', class: 'status-danger' },
    inativo: { text: 'Inativo', class: 'status-muted' },
    expulso: { text: 'Expulso', class: 'status-danger' },
  };
  return labels[status] || { text: status, class: 'status-muted' };
}

// Paginacao
function paginate(page, limit, total) {
  const totalPages = Math.ceil(total / limit);
  const currentPage = Math.max(1, Math.min(page, totalPages));
  const offset = (currentPage - 1) * limit;

  return {
    currentPage,
    totalPages,
    total,
    limit,
    offset,
    hasNext: currentPage < totalPages,
    hasPrev: currentPage > 1,
  };
}

// Slug
function slugify(text) {
  return text
    .toString()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^\w\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .trim();
}

module.exports = {
  formatDate,
  formatDateTime,
  formatDateRelative,
  formatMoney,
  formatCPF,
  formatPhone,
  memberTime,
  memberBadge,
  paymentStatusLabel,
  memberStatusLabel,
  paginate,
  slugify,
};
