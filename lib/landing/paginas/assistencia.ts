import type { PaginaDeCaptacao } from "../tipos";

const MENSAGEM =
  "Olá! Preciso de assistência técnica para meu ____ (notebook/PC, marca e modelo). O problema é: ____. Pode me passar o orçamento?";

export const assistencia: PaginaDeCaptacao = {
  slug: "assistencia",
  nome: "Assistência técnica",
  chamada: "Assistência técnica de notebook e PC em Campinas, com orçamento pelo WhatsApp antes de qualquer serviço.",
  seo: {
    titulo: "Assistência Técnica de Notebook e PC em Campinas",
    descricao:
      "Assistência técnica de notebook e PC em Campinas: orçamento pelo WhatsApp antes do serviço, bancada própria no Cambuí, nota fiscal e garantia legal.",
    palavras: [
      "assistência técnica campinas",
      "assistência técnica notebook campinas",
      "conserto de pc campinas",
      "assistência de computador cambuí",
      "técnico de informática campinas",
      "pc não liga campinas",
      "upgrade de pc campinas",
      "orçamento assistência técnica whatsapp",
    ],
    tipoDeServico: "Assistência técnica de informática",
    catalogo: [
      "Diagnóstico de notebook e PC",
      "Troca de tela, teclado e fonte",
      "Upgrade de SSD e memória",
      "Formatação com backup",
      "Limpeza e manutenção preventiva",
    ],
  },
  hero: {
    contexto: "Bancada própria no Cambuí, em Campinas",
    titulo: "Assistência técnica sem empurrar serviço",
    texto:
      "Notebook ou PC parado, lento ou com defeito: a Balão da Informática Anchieta diagnostica, manda o orçamento pelo WhatsApp e só mexe depois da sua aprovação. Bancada na Av. Anchieta, 789.",
    imagem: { src: "/images/landing/v2/manutencao.jpg", alt: "Técnico testando um computador aberto na bancada da loja" },
    mensagem: MENSAGEM,
    botao: "Pedir orçamento no WhatsApp",
    secundario: { rotulo: "O que a bancada resolve", href: "#secao-1" },
    fatos: [
      { valor: "Orçamento antes", rotulo: "nada é feito sem a sua aprovação" },
      { valor: "Bancada própria", rotulo: "na Av. Anchieta, 789, Cambuí" },
      { valor: "Nota fiscal", rotulo: "e garantia legal do serviço" },
      { valor: "Notebook e PC", rotulo: "de mesa, gamer e all-in-one" },
    ],
  },
  assistente: {
    titulo: "O que aconteceu com a máquina?",
    texto: "Três toques e a mensagem já descreve o caso para a bancada.",
    abertura: MENSAGEM,
    fecho: "Posso mandar foto ou vídeo do problema?",
    botao: "Enviar para a bancada",
    perguntas: [
      { rotulo: "Aparelho", pergunta: "Qual é a máquina?", opcoes: ["Notebook", "PC de mesa", "PC gamer", "All-in-one"] },
      {
        rotulo: "Problema",
        pergunta: "Qual é o sintoma?",
        varias: true,
        opcoes: ["Não liga", "Muito lento", "Esquenta ou desliga", "Tela com defeito", "Barulho ou travamento"],
      },
      { rotulo: "Urgência", pergunta: "É para quando?", opcoes: ["Uso para trabalhar, é urgente", "Esta semana", "Sem pressa"] },
    ],
  },
  secoes: [
    {
      tipo: "dores",
      titulo: "O que a bancada resolve",
      texto: "Do defeito simples ao upgrade que adia a troca da máquina. O preço de cada caso sai no orçamento, não nesta página.",
      itens: [
        {
          titulo: "Não liga ou desliga sozinho",
          texto: "Fonte, placa-mãe, memória ou superaquecimento: o diagnóstico separa a peça barata do reparo maior antes de você gastar.",
        },
        {
          titulo: "Lento para tudo",
          texto: "HD antigo é o culpado mais comum. SSD e memória costumam devolver a velocidade e custam bem menos que um computador novo.",
        },
        {
          titulo: "Tela, teclado e dobradiça",
          texto: "Peça pelo modelo exato da máquina, com teste antes da troca para não gastar duas vezes no defeito errado.",
        },
        {
          titulo: "Vírus, sistema e formatação",
          texto: "Formatação com backup do que for combinado: documentos, fotos e favoritos voltam para a máquina limpa.",
        },
        {
          titulo: "Manutenção preventiva",
          texto: "Limpeza interna e troca de pasta térmica para a máquina parar de esquentar e durar mais, principalmente em PC gamer e notebook de trabalho.",
        },
      ],
    },
    {
      tipo: "passos",
      titulo: "Como funciona o atendimento",
      texto: "Você aprova pelo WhatsApp (19) 98751-0267. Sem aprovação, a máquina espera.",
      itens: [
        { titulo: "Descreva o problema", texto: "Mensagem, foto ou vídeo do sintoma, com marca e modelo. Já adianta a causa provável." },
        { titulo: "Diagnóstico na bancada", texto: "A máquina é testada na loja, no Cambuí. O teste confirma o defeito antes do orçamento fechado." },
        { titulo: "Orçamento no WhatsApp", texto: "Peça, mão de obra e prazo daquele caso, por escrito. Não aprovou, não mexe." },
        { titulo: "Retirada testada", texto: "Serviço conferido no balcão, com nota fiscal e garantia legal." },
      ],
    },
    {
      tipo: "beneficios",
      titulo: "Por que a assistência da loja",
      itens: [
        {
          titulo: "Quem vende é quem conserta",
          texto: "A Balão vende, monta e mantém computador no mesmo endereço. Se o conserto não valer a pena, a bancada diz e mostra a conta do upgrade ou da troca.",
        },
        {
          titulo: "Seus dados tratados com cuidado",
          texto: "Serviço que apaga disco passa por backup combinado antes. Se o disco já não lê, o caso vira recuperação de dados e você autoriza antes.",
        },
        {
          titulo: "Peça e serviço separados no orçamento",
          texto: "Você sabe quanto é a peça e quanto é a mão de obra. Sem número fechado que ninguém explica.",
        },
      ],
    },
    {
      tipo: "retorno",
      titulo: "Pedir retorno da bancada",
      texto: "Conte o sintoma e a máquina. A equipe retorna no WhatsApp com a causa provável e o caminho do orçamento.",
      assunto: "Assistência técnica",
      campos: [
        { nome: "aparelho", rotulo: "Qual é a máquina?", opcoes: ["Notebook", "PC de mesa", "PC gamer", "All-in-one"] },
        { nome: "sintoma", rotulo: "Qual é o sintoma?", opcoes: ["Não liga", "Lento", "Esquenta", "Tela", "Outro"] },
      ],
    },
    {
      tipo: "texto",
      titulo: "Onde fica e quando atende",
      paragrafos: [
        "A bancada fica dentro da Balão da Informática Anchieta, na Av. Anchieta, 789, no Cambuí, em Campinas. Dá para trazer a máquina, acompanhar o orçamento pelo WhatsApp (19) 98751-0267 e retirar no balcão quando ficar pronta.",
        "Horário: segunda a quinta, 8h às 18h. Sexta, 8h às 17h. Sábado, 8h às 13h. Conserto específico de notebook, com os defeitos mais comuns detalhados, está na página de conserto de notebook.",
      ],
    },
    {
      tipo: "atalhos",
      titulo: "Siga pelo que você precisa",
      itens: [
        { titulo: "Conserto de notebook", texto: "Defeitos e causas prováveis, um a um.", href: "/manutencao", imagem: "/images/landing/v2/manutencao.jpg" },
        { titulo: "Upgrade de SSD e memória", texto: "Para a máquina lenta voltar a responder.", href: "/upgrade-ssd", imagem: "/images/landing/v2/manutencao.jpg" },
        { titulo: "Formatação com backup", texto: "Sistema limpo sem perder os arquivos.", href: "/formatacao", imagem: "/images/landing/v2/sistemas.jpg" },
        { titulo: "PC para empresas", texto: "Parque de máquinas com proposta rápida.", href: "/empresas", imagem: "/images/landing/v2/notebooks.jpg" },
      ],
    },
  ],
  perguntas: [
    {
      pergunta: "Vocês consertam notebook e PC de mesa?",
      resposta:
        "Sim. A bancada da Balão da Informática Anchieta (Av. Anchieta, 789, Cambuí, Campinas) atende notebook, PC de mesa, PC gamer e all-in-one, com orçamento pelo WhatsApp (19) 98751-0267 antes de qualquer serviço.",
    },
    {
      pergunta: "Quanto custa a assistência técnica?",
      resposta:
        "Depende do defeito e da peça. O orçamento chega pelo WhatsApp com peça e mão de obra separados, e nada é feito sem a sua aprovação. Preço e prazo confirmados pelo WhatsApp.",
    },
    {
      pergunta: "Vale a pena consertar ou trocar de computador?",
      resposta:
        "A bancada faz essa conta com você: se o reparo chega perto do valor de uma máquina seminova ou nova, isso aparece no orçamento antes da decisão. Muitas vezes SSD e memória resolvem por bem menos.",
    },
    {
      pergunta: "O serviço tem garantia?",
      resposta:
        "O serviço sai com nota fiscal e garantia legal. Peça nova segue a garantia de quem fabricou a peça. Na dúvida sobre o seu caso, pergunte no balcão o que está coberto.",
    },
    {
      pergunta: "Preciso levar a máquina até a loja?",
      resposta:
        "O diagnóstico fechado pede a máquina na bancada, na Av. Anchieta, 789, Cambuí. Antes de sair de casa, mande o sintoma pelo WhatsApp: foto ou vídeo já adianta a causa provável e evita viagem à toa.",
    },
  ],
  tituloDasPerguntas: "Perguntas frequentes",
  temas: ["assistencia", "conserto", "notebook", "pc", "upgrade", "manutencao"],
  termosDoBlog: ["assistência técnica", "conserto", "notebook lento", "diagnóstico", "upgrade"],
  relacionadas: ["manutencao", "upgrade-ssd", "formatacao", "recuperacaodados"],
  final: {
    titulo: "Mande o sintoma para a bancada",
    texto: "Uma mensagem já adianta a causa provável. Orçamento pelo WhatsApp, sem compromisso, na Av. Anchieta, 789, Cambuí.",
    botao: "Falar com a assistência",
    mensagem: MENSAGEM,
  },
};
