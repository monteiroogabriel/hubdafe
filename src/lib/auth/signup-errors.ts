export const signupErrorMessages: Record<string, string> = {
  account_exists:
    "Este e-mail ou telefone pode já estar associado a uma conta. Tente entrar ou recuperar sua senha.",
  email:
    "Confira o endereço de e-mail informado.",
  email_delivery:
    "Não foi possível enviar o e-mail de confirmação para este endereço. Tente mais tarde ou fale com a administração.",
  origin:
    "A página foi aberta por um endereço diferente do configurado para este ambiente. Reabra o cadastro pelo endereço correto e tente novamente.",
  invalid:
    "Confira os dados do formulário e tente novamente.",
  password:
    "Use uma senha de pelo menos 8 caracteres.",
  rate_limit:
    "Muitas tentativas em pouco tempo. Aguarde alguns minutos antes de tentar novamente.",
  service:
    "O serviço de cadastro está temporariamente indisponível. Tente novamente mais tarde.",
  signup_disabled:
    "Novos cadastros estão temporariamente indisponíveis. Tente novamente mais tarde.",
  phone:
    "Confira o país e informe um telefone válido, incluindo o código de área quando necessário.",
};

export function getSignupErrorMessage(code?: string | null) {
  return signupErrorMessages[code ?? ""] ??
    "Não foi possível concluir o cadastro. Confira os dados ou tente entrar se já possui uma conta.";
}
