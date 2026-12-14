import type { PaginaDeCaptacao } from "../tipos";

const MENSAGEM =
  "Olá! Sou de uma empresa/escola em Campinas e preciso de PCs ou notebooks. Pode montar uma proposta?";

export const empresas: PaginaDeCaptacao = {
  slug: "empresas",
  nome: "PC para empresas",
  chamada: "PCs e notebooks para empresas e escolas de Campinas, com proposta no próximo dia útil pelo WhatsApp.",
  seo: {
    titulo: "PC e Notebook para Empresas e Escolas em Campinas",
    descricao:
      "PCs e notebooks para empresas e escolas de Campinas: proposta no próximo dia útil pelo WhatsApp, montagem sob medida, nota fiscal e loja física no Cambuí.",
    palavras: [
      "pc para empresa campinas",
      "notebook para empresa campinas",
      "computador para escritório campinas",
      "pc para escola campinas",
      "montagem de pc para empresa",
      "notebook corporativo campinas",
      "renovar parque de computadores",
      "orçamento pc empresa whatsapp",
    ],
    tipoDeServico: "Venda de PCs e notebooks para empresas",
    catalogo: [
      "PC de escritório sob medida",
      "Notebook para equipe e home office",
      "PC para laboratório e sala de aula",
      "Upgrade do parque atual",
    ],
  },
  hero: {
    contexto: "Empresas e escolas de Campinas e região",
    titulo: "Funcionário parado custa mais que PC novo",
    texto:
      "A Balão da Informática Anchieta monta PCs e notebooks sob medida para a sua operação, com proposta no próximo dia útil pelo WhatsApp. Loja física na Av. Anchieta, 789, no Cambuí: você sabe onde cobrar se algo der errado.",
    imagem: { src: "/images/landing/v2/notebooks.jpg", alt: "Notebooks alinhados para entrega a uma empresa" },
    mensagem: MENSAGEM,
    botao: "Pedir proposta no WhatsApp",
    secundario: { rotulo: "Como funciona", href: "#secao-2" },
    fatos: [
      { valor: "Proposta rápida", rotulo: "no próximo dia útil, pelo WhatsApp" },
      { valor: "Sob medida", rotulo: "configuração pelo uso real da equipe" },
      { valor: "Nota fiscal", rotulo: "em nome da empresa" },
      { valor: "Loja física", rotulo: "Av. Anchieta, 789, Cambuí" },
    ],
  },
  assistente: {
    titulo: "O que a sua empresa precisa?",
    texto: "Três toques e a mensagem já chega pronta para montar a proposta.",
    abertura: MENSAGEM,
    fecho: "Pode mandar a proposta por aqui?",
    botao: "Enviar e pedir proposta",
    perguntas: [
      { rotulo: "Tipo", pergunta: "É para quem?", opcoes: ["Empresa", "Escola", "Escritório / home office", "Órgão ou instituição"] },
      {
        rotulo: "Necessidade",
        pergunta: "O que você procura?",
        varias: true,
        opcoes: ["PCs de escritório", "Notebooks", "Laboratório / sala de aula", "Renovar máquinas antigas"],
      },
      { rotulo: "Quantidade", pergunta: "Quantas máquinas, mais ou menos?", opcoes: ["1 a 3", "4 a 10", "11 a 30", "Mais de 30", "Ainda não sei"] },
    ],
  },
  secoes: [
    {
      tipo: "dores",
      titulo: "O parque velho cobra todo dia",
      texto: "Não é o preço da máquina nova que pesa. É o que a antiga custa em tempo parado, retrabalho e chamado de suporte.",
      itens: [
        {
          titulo: "Funcionário esperando o PC ligar",
          texto: "Máquina lenta rouba minutos de todo mundo, todo dia. Somado no mês, é salário pago para esperar tela de carregamento.",
        },
        {
          titulo: "Cada um com um computador diferente",
          texto: "Parque misturado vira pesadelo de manutenção: peça que não encaixa, sistema que não atualiza, ninguém sabe o que tem dentro de cada máquina.",
        },
        {
          titulo: "Comprar no varejo e ficar sem suporte",
          texto: "PC de prateleira vem com configuração genérica e, quando quebra, o suporte é um 0800. Empresa precisa de quem atende e resolve na cidade.",
        },
        {
          titulo: "Escola com laboratório parado",
          texto: "Aula de informática cancelada porque metade das máquinas não liga. Laboratório precisa de máquina simples, igual e fácil de manter.",
        },
      ],
    },
    {
      tipo: "beneficios",
      titulo: "Por que comprar com uma loja da cidade",
      itens: [
        {
          titulo: "Montagem sob medida",
          texto: "A configuração nasce do uso: planilha e sistema de gestão não pedem o mesmo PC que edição de vídeo ou laboratório. Você não paga por peça que não usa.",
        },
        {
          titulo: "Assistência própria",
          texto: "A mesma loja que vende é a que conserta, na Av. Anchieta, 789. Deu problema, a máquina entra na bancada daqui, não numa caixa para outro estado.",
        },
        {
          titulo: "Nota fiscal e retirada no balcão",
          texto: "Compra documentada em nome da empresa e retirada na loja, no Cambuí, sem depender de transportadora para começar a trabalhar.",
        },
        {
          titulo: "Upgrade antes de trocar tudo",
          texto: "Às vezes o parque não precisa ser trocado: SSD e memória devolvem a velocidade por uma fração do custo. A proposta diz o que vale trocar e o que vale manter.",
        },
      ],
    },
    {
      tipo: "passos",
      titulo: "Como funciona a proposta",
      texto: "Sem formulário longo e sem esperar vendedor ligar. Tudo pelo WhatsApp (19) 98751-0267.",
      itens: [
        { titulo: "Conte a necessidade", texto: "Quantidade de máquinas, o que a equipe roda e o prazo. Foto do parque atual ajuda, se tiver." },
        { titulo: "Receba a proposta", texto: "Configuração, condições e prazo de entrega no próximo dia útil, em documento que dá para aprovar internamente." },
        { titulo: "Aprove e agende", texto: "Aprovou, a loja monta, testa e deixa as máquinas prontas para retirar no balcão ou combinar a entrega." },
        { titulo: "Suporte na cidade", texto: "Depois da entrega, a assistência continua sendo a da loja: upgrade, conserto e reposição sem sair de Campinas." },
      ],
    },
    {
      tipo: "retorno",
      titulo: "Pedir a proposta",
      texto: "Deixe o WhatsApp e o tamanho da necessidade. A equipe retorna com a proposta no próximo dia útil.",
      assunto: "PC para empresa",
      campos: [
        { nome: "tipo", rotulo: "É para quem?", opcoes: ["Empresa", "Escola", "Escritório / home office", "Instituição"] },
        { nome: "quantidade", rotulo: "Quantas máquinas?", opcoes: ["1 a 3", "4 a 10", "11 a 30", "Mais de 30"] },
      ],
    },
    {
      tipo: "texto",
      titulo: "Loja física no Cambuí, não só um site",
      paragrafos: [
        "A Balão da Informática Anchieta fica na Av. Anchieta, 789, no Cambuí, em Campinas. É loja de balcão: você entra, vê a máquina, fala com quem monta e com quem conserta. Para empresa, isso vale tanto quanto a configuração — quando algo para, existe um endereço e um responsável.",
        "Horário: segunda a quinta, 8h às 18h. Sexta, 8h às 17h. Sábado, 8h às 13h. O WhatsApp da loja é o (19) 98751-0267.",
      ],
    },
    {
      tipo: "atalhos",
      titulo: "Também resolvemos",
      itens: [
        { titulo: "Notebooks", texto: "Para equipe, home office e diretoria.", href: "/notebooks", imagem: "/images/landing/v2/notebooks.jpg" },
        { titulo: "Montagem de PC", texto: "Configuração sob medida, peça a peça.", href: "/montagempc", imagem: "/images/landing/v2/montagempc.jpg" },
        { titulo: "Assistência técnica", texto: "Conserto e upgrade do parque atual.", href: "/assistencia", imagem: "/images/landing/v2/manutencao.jpg" },
        { titulo: "Licenças Microsoft", texto: "Windows e Office para as máquinas novas.", href: "/microsoft", imagem: "/images/landing/v2/microsoft.jpg" },
      ],
    },
  ],
  perguntas: [
    {
      pergunta: "Vocês atendem empresas e escolas em Campinas?",
      resposta:
        "Sim. A Balão da Informática Anchieta (Av. Anchieta, 789, Cambuí) monta PCs e notebooks para empresas, escritórios e escolas de Campinas e região, com nota fiscal em nome da empresa e retirada no balcão.",
    },
    {
      pergunta: "Em quanto tempo recebo a proposta?",
      resposta:
        "A proposta sai no próximo dia útil pelo WhatsApp (19) 98751-0267, com configuração, condições e prazo de entrega. Para isso, basta dizer a quantidade de máquinas e o que a equipe vai rodar nelas.",
    },
    {
      pergunta: "Vale mais a pena trocar ou fazer upgrade do parque atual?",
      resposta:
        "Depende da idade e do uso das máquinas. SSD e memória resolvem boa parte da lentidão por bem menos que um PC novo. Na proposta, a loja separa o que vale manter do que vale trocar, sem empurrar troca desnecessária.",
    },
    {
      pergunta: "A loja dá suporte depois da compra?",
      resposta:
        "Sim, a assistência é própria, na mesma loja do Cambuí. Conserto, upgrade e reposição são resolvidos na cidade, com nota fiscal e garantia legal do serviço.",
    },
    {
      pergunta: "Preciso de poucas máquinas. Atendem também?",
      resposta:
        "Atendem. Escritório pequeno e home office entram no mesmo processo: proposta pelo WhatsApp, montagem sob medida e retirada no balcão.",
    },
  ],
  tituloDasPerguntas: "Perguntas frequentes",
  temas: ["empresas", "b2b", "pc", "notebook", "escola", "escritorio", "montagem"],
  termosDoBlog: ["empresa", "escritório", "notebook para trabalho", "pc para escritório", "upgrade"],
  relacionadas: ["notebooks", "montagempc", "manutencao", "microsoft"],
  final: {
    titulo: "Peça a proposta da sua empresa",
    texto: "Diga quantas máquinas e para qual uso. A proposta chega no próximo dia útil pelo WhatsApp, sem compromisso.",
    botao: "Pedir proposta no WhatsApp",
    mensagem: MENSAGEM,
  },
};
