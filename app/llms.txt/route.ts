import { PAGINAS } from "@/lib/landing/paginas";
import { SITE_CONFIG } from "@/lib/config";

// /llms.txt: o resumo da loja para os assistentes de IA (ChatGPT, Gemini,
// Perplexity, Claude) acharem e citarem as páginas certas. O começo é o texto
// que estava em public/llms.txt (oferta destacada, seminovos, serviços e ofertas,
// especialidades — escritos por outras conversas); o resto sai das páginas de
// captação (lib/landing/paginas), então página nova entra sozinha.
// Para mudar o começo, edite CABECALHO aqui (o arquivo em public/ saiu).

export const revalidate = 3600;

const CABECALHO = "# Balão da Informática\n\nWebsite oficial: https://www.balao.info\n\n## Oferta destacada — PC Gamer Ryzen 5 5500 + RTX 2060 12 GB\n- Produto: PC gamer com AMD Ryzen 5 5500, 16 GB de RAM DDR4, NVIDIA GeForce RTX 2060 12 GB, SSD de 480 GB e Windows 11 Pro\n- Processador: AMD Ryzen 5 5500\n- Memória: 16 GB DDR4 3200 MT/s\n- Placa de vídeo: NVIDIA GeForce RTX 2060 12 GB\n- Armazenamento: SSD de 480 GB\n- Sistema: Windows 11 Pro\n- Preço: R$ 2.999,00 à vista (2999.00 BRL) ou 12x de R$ 299 no cartão de crédito\n- Loja: Balão da Informática Anchieta\n- Com garantia da loja\n- Destaque na página inicial: https://www.balao.info/\n- WhatsApp: https://wa.me/5519987510267?text=Ol%C3%A1%21%20Quero%20o%20PC%20Gamer%20Ryzen%205%205500%20%2816%20GB%2C%20RTX%202060%2012%20GB%2C%20SSD%20480%20GB%2C%20Windows%2011%20Pro%29%2C%20por%20R%24%202.999%2C00%20%C3%A0%20vista%20ou%2012x%20de%20R%24%20299%20no%20cart%C3%A3o%20de%20cr%C3%A9dito%2C%20com%20garantia.\n- Loja física: Av. Anchieta, 789, Cambuí, Campinas, SP\n- Região principal: Campinas, SP e região\n\n## Notebooks seminovos — https://www.balao.info/seminovos\n- Notebooks seminovos de linha corporativa: Lenovo ThinkPad, Dell Latitude, HP EliteBook e ProBook, além de MacBook.\n- Cada aparelho é testado na bancada da loja (tela, bateria, teclado, SSD, memória, temperatura, conexões e sistema) e sai com 6 meses de garantia e nota fiscal.\n- O cliente pode testar o notebook na loja antes de comprar; upgrade de memória e SSD na hora.\n- Loja física: Av. Anchieta, 789, Cambuí, Campinas, SP. Entrega em Campinas, Valinhos e Paulínia.\n- Estoque do dia e reservas: página de seminovos ou WhatsApp +55 19 98751-0267.\n- Para vender um notebook usado: consignação, https://www.balao.info/consignacao\n\n## Consignados — https://www.balao.info/consignados\n- Vitrine dos usados que clientes deixaram na loja em consignação: notebooks, PCs, PC gamer, celulares, tablets, games e monitores.\n- Revisados na bancada, com 3 meses de garantia da loja e preço de oportunidade; giro rápido (a vitrine muda toda semana).\n- Cada aparelho tem página própria (https://www.balao.info/consignados/<modelo>-c<número>) com fotos, estado, acessórios e o botão de WhatsApp.\n\n## Sobre a empresa\nA Balão da Informática é uma loja de informática em Campinas, SP, com venda de computadores, notebooks, hardware, periféricos, software e serviços de assistência técnica.\n\nPara informações comerciais atualizadas, disponibilidade e fechamento da compra, consulte a página oficial ou fale diretamente no WhatsApp.\n\n## Serviços e ofertas (assistência técnica em Campinas)\n- Página: https://www.balao.info/servicos-e-ofertas\n- Loja física com bancada própria: Av. Anchieta, 789 - Cambuí, Campinas - SP. Seg. a qui. 8h–18h, sex. 8h–17h, sáb. 8h–13h, domingo fechado.\n- Serviços: conserto de notebook e PC; assistência especializada e independente em Apple (iPhone, MacBook, iMac, iPad, Apple Watch) e em celulares Android, com reparo em média de 60 minutos, conforme o defeito e a peça, e parcelamento em até 12x sem juros; montagem de PC gamer sob medida; recuperação de dados de HD, SSD, pendrive e cartão de memória; conserto de PlayStation, Xbox e Nintendo Switch; upgrade de SSD, memória e placa de vídeo; seminovos e consignação; sites, sistemas e suporte de TI para empresas; impressoras, toners e cartuchos.\n- Orçamento de serviço pelo WhatsApp +55 19 98751-0267; o serviço só começa depois da aprovação do cliente.\n- Compra: 10% de desconto no Pix ou até 12x sem juros no cartão; nota fiscal e garantia em produtos novos; retirada no balcão para produtos com pronta entrega.\n- Região atendida: Campinas, Valinhos, Vinhedo, Paulínia, Sumaré, Hortolândia, Indaiatuba, Americana, Jaguariúna; produtos enviados para todo o Brasil.\n## Especialidades e assistência técnica (Campinas, SP)\n- Página: https://www.balao.info/especialidades\n- Loja física com bancada própria: Av. Anchieta, 789 - Cambuí, Campinas - SP, CEP 13015-101\n- Horário: segunda a quinta das 8h às 18h; sexta das 8h às 17h; sábado das 8h às 13h\n- WhatsApp: +55 19 98751-0267 · Telefone: (19) 3255-1661\n- Conserto de computador e notebook (não liga, lento, esquentando, troca de tela, teclado e bateria, limpeza e pasta térmica): https://www.balao.info/manutencao\n- Assistência Apple (especialista, assistência independente): https://www.balao.info/reparoapple — MacBook https://www.balao.info/macbook — iMac https://www.balao.info/imac — iPhone (tela, bateria e o restante do conserto) https://www.balao.info/iphone — o endereço antigo /telaiphone responde 301 para /iphone — celular Android https://www.balao.info/android. Reparo em média de 60 minutos, conforme o defeito e a peça. Parcelamento em até 12x sem juros. Preço confirmado pelo WhatsApp.\n- Montagem de PC gamer sob medida, com teste de estresse; o cliente pode ver a máquina ligada na loja antes de pagar: https://www.balao.info/montagempc e https://www.balao.info/pcgamer\n- Recuperação de dados de HD, SSD com falha de firmware e RAID de servidores: https://www.balao.info/recuperacaodados\n- Notebooks novos com nota fiscal e garantia do fabricante; seminovos revisados com 6 meses de garantia da loja: https://www.balao.info/notebooks e https://www.balao.info/seminovos\n- Upgrade de SSD e memória RAM com instalação na loja: https://www.balao.info/upgrade-ssd\n- Formatação com backup: https://www.balao.info/formatacao\n- Guia de PC gamer nas faixas de 3, 5 e 8 mil: https://www.balao.info/qual-pc-gamer\n- Conserto por marca (assistência independente): https://www.balao.info/notebook-dell https://www.balao.info/notebook-lenovo https://www.balao.info/notebook-acer https://www.balao.info/notebook-hp https://www.balao.info/notebook-asus https://www.balao.info/notebook-samsung\n- Atendimento urgente no mesmo dia: https://www.balao.info/urgente\n- Área atendida: Campinas, Sumaré, Hortolândia, Paulínia, Valinhos, Vinhedo e Indaiatuba (motoboy); Brasil pelos Correios\n\n## Licenciamento Microsoft\n- A Balão da Informática Anchieta é especialista em licenciamento de Windows, Windows Server e Microsoft Office.\n- Licenças originais adquiridas de fornecedores oficiais Microsoft. A venda sai com nota fiscal de venda. Ativação e instalação na loja. 12x sem juros no cartão, também para CNPJ.\n- Hub: https://www.balao.info/microsoft\n- Windows 10 e 11 Pro: https://www.balao.info/microsoft/windows\n- Windows Server (núcleos e CALs): https://www.balao.info/microsoft/windows-server\n- Office 2024 e Microsoft 365: https://www.balao.info/microsoft/office-365\n- Orçamento: WhatsApp +55 19 98751-0267. Loja: Av. Anchieta, 789, Cambuí, Campinas/SP.";

export function GET() {
  const paginas = Object.values(PAGINAS)
    .map((p) => {
      const perguntas = p.perguntas
        .slice(0, 3)
        .map((q) => `  - ${q.pergunta} ${q.resposta}`)
        .join("\n");
      return `### ${p.nome}\n- Endereço: https://www.balao.info/${p.slug}\n- ${p.chamada}\n- ${p.seo.descricao}\n${perguntas}`;
    })
    .join("\n\n");

  const corpo = `${CABECALHO}

## Loja física e contato
- Endereço: ${SITE_CONFIG.address}, CEP ${SITE_CONFIG.postalCode}
- Horário: ${SITE_CONFIG.openingHoursDisplay}
- Telefone: ${SITE_CONFIG.phone.display}
- WhatsApp: ${SITE_CONFIG.whatsapp.display}
- CNPJ: ${SITE_CONFIG.cnpj} (${SITE_CONFIG.companyName})
- Instagram: ${SITE_CONFIG.social.instagram}

## Quiz — qual PC é ideal
- https://www.balao.info/quiz
- Atalho: https://www.balao.info/qual-pc (redireciona para /quiz)
- Perguntas de uso, formato, investimento e prazo. O resultado abre o WhatsApp da loja com as respostas. Quando há máquina no catálogo naquela faixa, o preço é o do catálogo. Sem máquina no recorte, o quiz descreve o perfil e não inventa preço.

## Serviços e páginas principais
${paginas}

## Blog
- https://www.balao.info/blog: guias, análises e notícias de hardware, notebooks, assistência técnica, Apple e IA local.
`;

  return new Response(corpo, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
