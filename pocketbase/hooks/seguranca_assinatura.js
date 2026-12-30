// @ts-nocheck

/**
 * SEGURANÇA DE ASSINATURA E PERMISSÕES — ORÇAFÁCIL
 *
 * Impede que um usuário comum, pela API pública do PocketBase:
 * 1. se torne administrador (campo `admin` na coleção users);
 * 2. crie para si um plano pago/ativo sem pagar (coleção planos).
 *
 * Planos pagos só são ativados pelo servidor (webhook / consulta Asaas) ou por um admin.
 */

function ehAdminOuSuperuser(e) {
  try {
    if (e.hasSuperuserAuth && e.hasSuperuserAuth()) return true;
  } catch (_) {}
  const auth = e.auth;
  if (!auth) return false;
  try {
    if (auth.isSuperuser && auth.isSuperuser()) return true;
  } catch (_) {}
  return auth.getBool("admin") === true;
}

// Cadastro: ninguém se cadastra já como admin
onRecordCreateRequest((e) => {
  if (!ehAdminOuSuperuser(e)) {
    e.record.set("admin", false);
  }
  e.next();
}, "users");

// Edição de perfil: usuário comum não pode alterar o campo admin
onRecordUpdateRequest((e) => {
  if (!ehAdminOuSuperuser(e)) {
    const original = e.record.original();
    e.record.set("admin", original ? original.getBool("admin") : false);
  }
  e.next();
}, "users");

// Criação direta de plano pela API: usuário comum só ganha o teste grátis de 7 dias
onRecordCreateRequest((e) => {
  if (!ehAdminOuSuperuser(e)) {
    const fimTrial = new Date();
    fimTrial.setDate(fimTrial.getDate() + 7);
    e.record.set("user_id", e.auth ? e.auth.id : e.record.getString("user_id"));
    e.record.set("plano", "essencial");
    e.record.set("status", "trial");
    e.record.set("trial_ate", fimTrial.toISOString());
    e.record.set("renovacao_em", "");
    e.record.set("aviso_teste_enviado", false);
  }
  e.next();
}, "planos");

// Edição direta de plano pela API: somente admin/superuser
onRecordUpdateRequest((e) => {
  if (!ehAdminOuSuperuser(e)) {
    throw new ForbiddenError(
      "A assinatura só pode ser alterada após a confirmação do pagamento.",
    );
  }
  e.next();
}, "planos");
