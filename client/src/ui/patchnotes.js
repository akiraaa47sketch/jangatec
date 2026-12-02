// Notas de atualização (aba "Novidades" do menu). A primeira entrada é a versão atual: aparece
// aberta e com os destaques em cartões; as outras ficam recolhidas (clique para abrir).
// Para um patch novo: adicione um objeto NO TOPO da lista (com um `id` novo — o selo "NOVO" volta).
//   { id, versao, data, titulo, destaques?: [{ tag, titulo, texto }], secoes: [{ icone, nome, itens: [] }] }
// Nos textos, **assim** vira negrito.
export const PATCH_NOTES = [
  {
    id: '0.53', versao: 'v0.53', data: '02/12/2026', titulo: 'Combate no estilo Sea of Thieves',
    destaques: [
      { tag: 'Combate', titulo: 'Simples e livre', texto: 'Clique = corte, revés e corte forte, com passo à frente — dá para **andar e pular golpeando**. **Segure e solte** para a **investida**: dispara para a frente, acerta o primeiro no caminho, derruba e quebra a guarda. Saiu o aparo e o corpo a corpo **não gasta mais fôlego**.' },
      { tag: 'Combate', titulo: 'Defesa que rebate', texto: 'Defender segura tudo o que vem de frente. O golpe leve do inimigo **rebate** na sua lâmina e ele fica aberto; o pesado te empurra; chute e **⚠** quebram a defesa. Sem janela de tempo para errar.' },
      { tag: 'Inimigos', titulo: 'Golpe no tempo certo', texto: 'O inimigo arma o golpe com o próprio movimento do corte e o **dano só cai quando a lâmina passa** — o que você vê é o que acerta.' },
      { tag: 'Animações', titulo: 'Golpes em arco', texto: 'Em 1ª pessoa a espada agora **varre a tela em arco** (corte, revés, diagonal, estocada e investida), a defesa deixa a lâmina deitada na frente do rosto e a câmera acompanha o corte. Os piratas e o seu corpo em 3ª pessoa **varrem o corte de verdade** de um lado ao outro.' },
    ],
    secoes: [],
  },
  {
    id: '0.52', versao: 'v0.52', data: '02/12/2026', titulo: 'Combate e movimento refeitos',
    destaques: [
      { tag: 'Combate', titulo: 'Esgrima de verdade', texto: 'O corpo a corpo foi refeito do zero. Sequência de **3 golpes** (corte, revés e estocada) em que **cada golpe compromete**: o próximo só sai depois do impacto, e clicar durante o golpe deixa o próximo guardado. **Segure** depois de um golpe para o **pesado**, que quebra a guarda. Correndo, o ataque vira **investida**. Levar um golpe interrompe o seu: trocar golpe por golpe não compensa mais.' },
      { tag: 'Combate', titulo: 'Defender, aparar e riposta', texto: 'Defender gasta fôlego a cada golpe e, sem fôlego, a guarda cede. Apertar **no instante do golpe** **apara**: o inimigo fica aberto e o próximo ataque vira uma **riposta**. Apertar e soltar sem parar não funciona. O **chute** empurra, quebra a guarda e joga pirata no mar; a **pistola de pederneira** agora é o **[R]** com arma branca.' },
      { tag: 'Cinema', titulo: 'Sem cenas de abate', texto: 'Saíram as cutscenes de finalização, a câmera de morte, a saudação e a câmera lenta nos abates — a luta não para mais. Também saíram a fúria, o ritmo, a postura, o travamento de lâminas e os textos piscando na tela: o acerto agora aparece só na **mira**.' },
      { tag: 'Inimigos', titulo: 'Golpes legíveis e justos', texto: 'Avisos claros (**!** leve, **!!** pesado, **⚠** esquive) e mais longos, e **no fim do aviso eles param de girar**: um passo para o lado faz o golpe passar. No 3º golpe seguido eles defendem ou recuam; de **guarda alta** só o **chute** ou o **pesado** abrem. Barra de vida discreta sobre quem apanhou.' },
      { tag: 'Movimento', titulo: 'Parkour', texto: 'Movimento com embalo, **agarrar bordas no ar**, passar **por cima de obstáculos baixos** correndo, **deslize** (correndo + Ctrl), **rolamento** na queda (Ctrl pouco antes de tocar o chão: sem dano) e pulo mais justo (vale logo depois de sair da borda ou apertado um pouco antes de pousar).' },
      { tag: 'Armas', titulo: 'Tiro mais justo', texto: '**Tiro na cabeça** dá mais dano, o dano **cai com a distância** (a escopeta perde muito de longe) e a mira **abre andando e pulando**. As animações de recarga continuam as mesmas.' },
    ],
    secoes: [],
  },
  {
    id: '0.51', versao: 'v0.51', data: '01/12/2026', titulo: 'Esgrima pirata e finalizações de cinema',
    destaques: [
      { tag: 'Combate', titulo: 'Ritmo de esgrima', texto: 'Acabou o spam: clique **uma vez por golpe, depois que ele acertar**. Martelar o clique deixa você **PRECIPITADO** (o combo quebra e o braço demora). O **anel da mira pisca** no instante certo: clicando **no ritmo** o golpe dá mais dano, atordoa mais e o próximo sai mais rápido — o combo inteiro no ritmo fecha com **TOUCHÉ!** O golpe leve gasta mais fôlego e inimigo derrubado não toma mais crítico.' },
      { tag: 'Inimigos', titulo: 'EM GUARDA', texto: 'Duelistas, piratas e fantasmas **leem quem martela** e levantam a **guarda de esgrima** (⚔ azul, luvas brilhando): golpe leve de frente é **aparado**. Abra com **chute**, golpe **pesado**, a **pistola** ou atacando de lado — se você esperar, ele avança com uma estocada.' },
      { tag: 'Armas', titulo: 'Pistola de pederneira', texto: 'Com arma branca, **defenda e clique em atacar** (no celular: **segure DEFENDER e toque ATACAR**): a mão esquerda saca uma **pistola de pederneira** e atira, com fumaça de pólvora negra. Um tiro e 7 s para recarregar; **à queima-roupa** arremessa o inimigo e quebra qualquer guarda.' },
      { tag: 'Cinema', titulo: 'Finalizações de cinema', texto: 'Postura quebrada + ataque = **cena de cinema**: a câmera sai do corpo e filma de lado em câmera lenta, com **barras pretas**, e você faz uma **estocada que atravessa**, um **giro** ou um **chute para o mar**. O **último inimigo** da luta ganha câmera de morte e, acabada a luta, vem a **saudação de esgrimista**. Em 1ª pessoa a **câmera acompanha a lâmina** em cada golpe. Dá para desligar as cenas em Gráficos.' },
    ],
    secoes: [
      { icone: '⚔', nome: 'Ajustes', itens: ['Removido o ranking de **ESTILO** (D → S) ao lado da mira — e o bônus de dano/fúria que vinha dele. A barra de **FÚRIA** e o aviso da **pistola** continuam.'] },
    ],
  },
  {
    id: '0.50', versao: 'v0.50', data: '01/12/2026', titulo: 'Combate reformulado',
    destaques: [
      { tag: 'Combate', titulo: 'Mais rápido e pesado', texto: 'Combo de **4 golpes** (corte, revés, estocada e um **final que arremessa**), quase sem gastar fôlego. **Todo golpe limpo atordoa** e corta o ataque que o inimigo estava armando. Os inimigos **não seguram mais tudo** na defesa: a guarda **racha** e quebra no 3º golpe seguido. A câmera **acompanha o alvo** durante a luta (bem mais forte no celular) e no celular o **DEFENDER é segurar** (toque rápido = parry).' },
      { tag: 'Combate', titulo: 'Chute voador e golpe aéreo', texto: 'O **chute arremessa**: voando, o inimigo bate na parede (**PAREDE!**), derruba quem estiver no caminho (**STRIKE!**) e pode cair **no mar** pela borda da jangada. **Pule e ataque** para o **golpe aéreo**: você cai esmagando, com onda de choque em volta. Inimigo morto **voa longe** e o último da luta cai em **câmera lenta**.' },
      { tag: 'Inimigos', titulo: 'Inimigos que pressionam', texto: 'Até **2 atacam juntos** e os outros rodeiam bem mais perto. Novo ataque de **SALTO** (cai em cima de você). Golpes pesados, giros e saltos têm **ARMADURA**: golpe leve não para — esquive, defenda ou use pesado/chute. Quem apanha **4 golpes seguidos REVIDA**: bata 3 ou 4 vezes e se defenda.' },
      { tag: 'Combate', titulo: 'Estilo e Fúria', texto: 'Perto da mira aparece o seu **ESTILO** (D → **S — SELVAGEM**): sobe **variando os golpes**, cai quando você apanha e aumenta um pouco o dano. A **FÚRIA** enche lutando; cheia, aperte **[R]** (no celular, o botão **FÚRIA**) para **8 s** de golpes mais rápidos e fortes que **atravessam guarda e armadura** e devolvem vida — o grito ainda arremessa quem estiver em volta.' },
    ],
    secoes: [],
  },
  {
    id: '0.49', versao: 'v0.49', data: '01/12/2026', titulo: 'Abordagem e tripulação de verdade',
    destaques: [
      { tag: 'Naval', titulo: 'Aborde os navios', texto: 'Na jangada, olhe para um navio pirata a até **60 m** e aperte **[E]** para **lançar o gancho e atravessar pela corda** até o convés. Lá dá para **matar a tripulação inteira** (o navio afunda sozinho) ou **acender o barril de pólvora da proa** — 6 segundos depois ele explode e o navio vai a pique. **[E]** no convés lança o gancho de volta para a jangada. Navio tomado por abordagem solta **2 caixotes a mais**.' },
      { tag: 'Naval', titulo: 'Tripulação viva', texto: 'Os piratas do navio não ficam mais parados: os **artilheiros andam até os canhões** do lado virado para a jangada, **socam a pólvora** e só então o canhão dispara. **Mosqueteiros** vão para a amurada e **atiram em quem está na jangada** (mirando antes do tiro). Bala de canhão no casco **derruba** quem está perto. Matar os artilheiros de longe **cala os canhões** de verdade.' },
      { tag: 'Eventos', titulo: 'Eventos mais variados', texto: 'Os eventos agora saem de um **baralho**: cada tipo aparece **uma vez antes de qualquer um repetir**, e o primeiro evento da partida **não repete o da partida anterior**. Eles também vêm **um pouco mais seguido** (75–125 s entre eventos). Eventos de água **acabam antes da seca** — nada de ondas gigantes ou raios no mar seco.' },
    ],
    secoes: [],
  },
  {
    id: '0.48', versao: 'v0.48', data: '01/12/2026', titulo: 'Engatilhar e mirar de verdade',
    destaques: [
      { tag: 'Armas', titulo: 'Revólver engatilha', texto: 'A cada tiro o **cão cai** e o personagem **puxa o cão de volta com o polegar** para engatilhar — o **tambor gira junto**, uma câmara por vez, como num revólver de verdade.' },
      { tag: 'Animação', titulo: 'Pulso firme na guarda', texto: 'Em 1ª pessoa o braço sai da luva como um **antebraço reto** e faz a curva no **cotovelo**, não mais logo depois da mão. Acabou o pulso quebrado na **guarda (Defender)** do martelo e das armas brancas, na mão da **escopeta** e na mão de apoio das armas longas. A mão de apoio agora segura **por baixo do guarda-mão**, com o braço descendo direto para o ombro — acabou o braço quilométrico em arco.' },
      { tag: 'Animação', titulo: 'Mira em 3ª pessoa', texto: 'Ao mirar (ou logo depois de atirar) a pílula **traz a arma até a frente do rosto**, com a mira na **linha do olho** e a outra mão apoiando: pistola e revólver de braços esticados, rifle e escopeta encostados no ombro.' },
    ],
    secoes: [],
  },
  {
    id: '0.47', versao: 'v0.47', data: '01/12/2026', titulo: 'Braços de desenho animado',
    destaques: [
      { tag: 'Visual', titulo: 'Luvas e braços novos', texto: 'As mãos viraram **luvas de desenho animado** (3 dedos + polegar, com o punho dobrado da luva) e o braço em 1ª pessoa virou uma **mangueira fina**, no mesmo estilo da pílula. Continuam na **cor das luvas** escolhida e fechando os dedos no cabo de cada arma, na 1ª e na 3ª pessoa.' },
      { tag: 'Animação', titulo: 'Fim do pulso quebrado', texto: 'Os braços agora são **mangueiras que se curvam** do ombro até a luva e sempre chegam **alinhadas com a mão** — em nenhuma pose (recarga do revólver, mira, golpes) o pulso dobra feio. Na **3ª pessoa** os braços rígidos da pílula viraram a mesma mangueira. Em 1ª pessoa os ombros ficam mais baixos (o braço não passa mais colado na câmera) e a mão de apoio do **rifle** foi para o começo do guarda-mão — acabou o "braço gigante".' },
    ],
    secoes: [],
  },
  {
    id: '0.46', versao: 'v0.46', data: '01/12/2026', titulo: 'Revólver com tambor de verdade',
    destaques: [
      { tag: 'Armas', titulo: 'Tambor novo', texto: 'O tambor do revólver foi **modelado de novo**: 6 câmaras furadas, estrias, estrela extratora, vareta e o braço que o faz **abrir para o lado**. Dá para ver **cada bala** (e os estojos vazios) dentro dele, e ele **gira uma câmara** a cada tiro.' },
      { tag: 'Armas', titulo: 'Bala a bala ou speedloader', texto: 'Faltando **até 3 balas**, o personagem abre o tambor, tira **só os estojos vazios** e coloca **bala por bala** (atirar no meio para a recarga depois da bala da vez). Faltando mais, ele **ejeta tudo** (as balas boas voltam para o bolso), encaixa o **speedloader** e põe as **6 de uma vez**.' },
    ],
    secoes: [],
  },
  {
    id: '0.45', versao: 'v0.45', data: '01/12/2026', titulo: 'Inimigos que leem você',
    destaques: [
      { tag: 'Combate', titulo: 'Spam não funciona mais', texto: 'Piratas, duelistas e chefes **aparam** seus golpes leves — e muito mais se você repete o mesmo golpe no mesmo ritmo. Aparado, você **cambaleia** e ele devolve na hora (dá para defender ou esquivar se reagir rápido). Golpe pesado, chute e riposta não dá para aparar; variar o ritmo e os golpes direcionais ajuda.' },
      { tag: 'Combate', titulo: 'Eles leem seus hábitos', texto: '**Defendeu cedo demais?** Ele troca o golpe no meio por um **chute** ou um **imbloqueável** ("FINTA"). **Esquivou cedo?** Ele **segura o golpe** até a esquiva acabar ("LEU A ESQUIVA"). **Carregando o pesado colado nele?** Ele interrompe. **Errou o golpe no vento?** Leva o troco sem esperar a vez. E os habilidosos recuam um passo depois de atacar.' },
      { tag: 'HUD', titulo: 'Ataque pelas costas', texto: '**Setas na borda da tela** mostram inimigos fora da vista armando um golpe em você (vermelha = golpe, amarela = pesado, azul = chute, **branca = defenda agora**). Ataques em dupla ficaram mais frequentes.' },
    ],
    secoes: [
      { icone: '🎓', nome: 'Quem é mais esperto', itens: ['Duelista e Faísca leem tudo; piratas, escafandrista e Soldador quase tudo; brutamontes e mutantes quase nada.', 'Dano dos inimigos não mudou — o que mudou é como eles lutam.'] },
    ],
  },
  {
    id: '0.44', versao: 'v0.44', data: '30/11/2026', titulo: 'Mouse preso no jogo e braços lisos',
    destaques: [
      { tag: 'PC', titulo: 'O mouse não escapa mais', texto: 'Quando o navegador soltava o mouse (Esc, Alt+Tab, fechar um menu pelo teclado), o jogo ficava num modo em que o **cursor andava solto no meio da tela e saía da janela**. Agora aparece **"Clique para voltar ao jogo"** e o clique prende o mouse de novo (esse clique não ataca). Também ignora os "pulos" gigantes de câmera que alguns navegadores mandam ao prender/soltar o mouse, e usa o movimento cru do mouse (sem aceleração) quando o navegador deixa.' },
      { tag: '1ª pessoa', titulo: 'Braços lisos', texto: 'Os braços eram dois cilindros de poucos lados com uma bolinha no cotovelo. Agora cada braço é **um tubo liso só**, que dobra **arredondado** no cotovelo e afina do ombro até o pulso (com um pouco de volume no antebraço).' },
    ],
    secoes: [],
  },
  {
    id: '0.43', versao: 'v0.43', data: '30/11/2026', titulo: 'Duelos de espada pirata e ondas consertadas',
    destaques: [
      { tag: 'Duelo', titulo: 'Postura e execução', texto: 'Cada inimigo tem uma **barra de postura** em cima da cabeça. Ela enche quando ele **defende**, quando as **lâminas se chocam**, com **parry** e com **chute**. Encheu = **POSTURA QUEBRADA**: aparece **EXECUTAR!** e o próximo golpe é um golpe de misericórdia em câmera lenta (mata os comuns; arranca um bom pedaço dos chefes).' },
      { tag: 'Duelo', titulo: 'Travamento de lâminas', texto: 'Às vezes o choque de espadas vira um **cabo de força**: os dois ficam cara a cara empurrando. **Aperte atacar sem parar** para vencer — ele cambaleia e pode **perder a arma** (fica fraco e sem golpes pesados por uns segundos). Perdeu? Leva um corte e cambaleia.' },
      { tag: 'Mar', titulo: 'Ondas não somem mais', texto: 'Na tempestade (e na de raios) uma onda gigante nova **apagava a anterior** justo quando ela chegava em você — agora até 3 ondas existem ao mesmo tempo. Também corrigido: as **tampas dos baús** viravam borrões gigantes na tela, e o relógio das ondas perdia precisão na placa de vídeo (ondas "picotadas"). Encostado na parede da onda, você vê a água em vez do fundo do mar.' },
    ],
    secoes: [
      { icone: '⚔', nome: 'Golpes direcionais', itens: ['**Correndo para a frente + atacar = ESTOCADA**: avança muito, alcance maior e **fura a guarda** (parte do dano passa).', '**De lado + atacar = CORTE LARGO**: arco bem aberto, pega vários.', '**Para trás + atacar = CORTE RECUANDO**: corta e pula para trás.', 'No celular vale a direção do analógico.'] },
      { icone: '🏴‍☠️', nome: 'Piratas', itens: ['Inimigos gritam durante o duelo ("En garde!", "Arrr!", "Rato de porão!").', 'Parry perfeito num golpe pesado às vezes arranca a arma do inimigo.'] },
      { icone: '📱', nome: 'Celular', itens: ['Botão **✋** no topo da tela: abre direto o modo de arrastar e redimensionar os botões e o HUD.'] },
    ],
  },
  {
    id: '0.42', versao: 'v0.42', data: '30/11/2026', titulo: 'HUD novo, baú que abre, celular completo e sons da abertura',
    destaques: [
      { tag: 'HUD', titulo: 'Arraste o HUD para onde quiser', texto: 'Em **Gráficos → ✋ HUD** (no celular: **⋯ Mais → Personalizar HUD**) dá para **arrastar** vida, arma, barra rápida, avisos e cada botão de toque, mudar o **tamanho** de cada um, o tamanho geral e a **opacidade**. Fica salvo (um layout para o celular, outro para o PC).' },
      { tag: 'Baú', titulo: 'O baú abre de verdade', texto: 'A tampa **estoura para trás com um tranco** e sai uma **luz dourada** de dentro; só depois a janela abre — como a tampa de um baú — e os itens **saltam** um por um, em espaços com a cor da raridade.' },
      { tag: 'Som', titulo: 'Cutscene com trilha e efeitos', texto: 'A abertura ganhou **trilha sonora** e sons próprios: chuva no casco, rádio chiando, tambores acelerando na turbulência, **pancada** quando o raio acerta, alarme da cabine, vento rugindo na queda, **silêncio** depois do impacto, coração e respiração ao acordar, gaivotas e um tema de esperança quando a jangada aparece.' },
    ],
    secoes: [
      { icone: '📱', nome: 'Celular', itens: ['Botões novos: **chute**, **agachar** (liga/desliga) e o menu **⋯ Mais** com zoom, trocar arma, banjo, dessoldar, 1ª/3ª pessoa, ajuda, FPS e personalizar HUD.', 'Construção com **todas** as ações no toque: girar 15°, inclinar, endireitar, girar livre, inverter, para a mira, encaixe.', 'Botão de **dessoldar** aparece sozinho perto de uma peça soldada; a vela vira segurando.', 'Os botões mostram o nome da ação e mudam conforme o contexto (Atirar/Atacar/Pegar/Disparar, Usar/Abrir/Sair, Mirar/Defender) e vibram ao tocar.'] },
      { icone: '🖥', nome: 'HUD', itens: ['Vida num disco de vidro com aro de latão; arma num cartão com a munição grande.', 'Barra rápida com ícone das armas e brilho no espaço ativo; mensagens e aviso de interação novos.'] },
      { icone: '🔊', nome: 'Sons', itens: ['Golpes, cortes no ar, baú abrindo (trinco, rangido, tampa e brilho), pegar item e inimigo caindo refeitos.', 'Um pouco de reverberação em tudo (o som ganha espaço).'] },
    ],
  },
  {
    id: '0.41', versao: 'v0.41', data: '30/11/2026', titulo: 'Invadir navios, inimigos mais espertos e loot arrumado',
    destaques: [
      { tag: 'Naval', titulo: 'Invada o navio e limpe na espada', texto: 'Os navios de canhão agora têm **tripulação de verdade** no convés. Suba pela escada de corda: quando alguém invade, **todos largam os canhões** (o navio para de atirar) e vêm defender. Acabou com a tripulação — o navio vai a pique pouco depois.' },
      { tag: 'Combate', titulo: 'Inimigos e chefes com golpes novos', texto: '**Golpe atrasado** (segura o braço armado — quem defende cedo erra o parry), **investida** de longe, **giro de 360°**, combos com **ritmo quebrado** que terminam pesado e golpes **imbloqueáveis** (aviso roxo ⚠ — só esquivando). Mini chefe e chefes ganharam repertório próprio e, enfurecidos, atacam mais rápido e com um golpe a mais.' },
      { tag: 'Loot', titulo: 'Armas variadas de verdade', texto: 'Metade das armas das primeiras zonas era forçada a ser pistola/revólver (e o revólver ainda repetia na tabela) — vinha quase só revólver. Agora cada zona sorteia entre **facão, sabre, pistola, revólver, escopeta, rifle…** com pesos próprios.' },
    ],
    secoes: [
      { icone: '⚓', nome: 'Mar', itens: ['Navios piratas (batalha, abordagem e navio-fantasma) **só aparecem depois que a jangada tem um canhão**; antes disso vêm só as balsas.', '**20% das ilhas têm UM canhão improvisado** jogado perto do acampamento (pegue, carregue e solde na jangada).', 'Navio de abordagem sem tripulação também afunda (antes ele fugia).'] },
      { icone: '⚔', nome: 'Inimigos', itens: ['Defender o golpe imbloqueável quebra a guarda e você toma o dano cheio.', 'Quem fica só defendendo leva mais chutes e golpes imbloqueáveis.', 'Pancadas em área dos brutamontes e chefes soltam onda de choque no chão.'] },
    ],
  },
  {
    id: '0.40', versao: 'v0.40', data: '30/11/2026', titulo: 'Combate corpo a corpo: mais impacto, parry e contra-ataque',
    destaques: [
      { tag: 'Parry', titulo: 'O "!" fica BRANCO na hora certa', texto: 'Quando o golpe do inimigo está chegando, o aviso **fica branco, cresce e dá um brilho sonoro** — defenda nesse instante. A janela ficou um pouco maior, mas **apertar a defesa sem parar** (spam) trava o parry por um instante.' },
      { tag: 'Riposta', titulo: 'Contra-ataque depois do parry', texto: 'Parry certo = **câmera lenta** e aparece **CONTRA-ATAQUE!** perto da mira: o próximo clique vira uma **estocada devastadora** (~3× o dano) que avança até o inimigo e o derruba. A **esquiva perfeita** (esquivar no último instante) também libera o contra-ataque.' },
      { tag: 'Impacto', titulo: 'Golpes que pesam', texto: 'A arma deixa um **rastro** no corte, o inimigo pisca **branco** no acerto, sai um **jato de faíscas na direção do golpe** e a câmera dá um **tranco para o lado do corte** (o FOV fecha nos golpes fortes). Animações em 1ª pessoa com preparação maior e corte bem mais rápido.' },
    ],
    secoes: [
      { icone: '⚔', nome: 'Golpes', itens: ['**Investida:** atacar logo depois da esquiva dá uma estocada que avança e não é interrompida pelo choque de lâminas.', '**Combo:** acertos seguidos sem apanhar sobem o contador (2×, 3×…) e dão **+2% de dano por acerto** (até +20%). Levou dano, zera.', 'Hit-stop proporcional à força do golpe (e um pouco maior ao acertar vários de uma vez).', 'Matar com o pesado ou com o final do combo dá uma câmera lenta curtinha.'] },
      { icone: '🛡', nome: 'Defesa', itens: ['Parry: janela de 0,22 s (0,16 s contra o pesado "!!"); o inimigo fica atordoado por mais tempo.', 'Parry contra o pesado = **PARRY PERFEITO**, com câmera lenta maior.'] },
      { icone: '🎥', nome: 'Câmera e efeitos', itens: ['Rastro da arma também na 3ª pessoa.', 'O tranco de câmera segue a opção **Gráficos → Tremor**.'] },
    ],
  },
  {
    id: '0.39', versao: 'v0.39', data: '27/11/2026', titulo: 'Recargas arrumadas: pistola e escopeta',
    destaques: [
      { tag: 'Escopeta', titulo: 'Cartucho por cartucho, de verdade', texto: 'Na recarga o personagem **deita a escopeta de lado**, pega o cartucho no cinto e **encaixa na janela embaixo da culatra**, empurrando para dentro do tubo — dá para ver cada cartucho entrando. No fim a arma volta de pé e bombeia.' },
      { tag: 'Pistola', titulo: 'Engatilhar sem braço torto', texto: 'A mão esquerda agora segura o ferrolho **por cima, vindo da esquerda** (palma em cima, dedos do outro lado) e a pistola inclina na direção dela. Antes a mão chegava pela direita, o antebraço cruzava a arma e o pulso dobrava ao contrário.' },
    ],
    secoes: [
      { icone: '🔴', nome: 'Cartucho novo', itens: ['Modelo de cartucho calibre 12: tubo plástico com frisos, ponta fechada em estrela, base de latão com aro e espoleta.', 'O mesmo modelo aparece na mão, nos cartuchos ejetados ao bombear e nos cartuchos largados no chão.'] },
      { icone: '🖐', nome: 'Pulso e armas longas', itens: ['O braço esquerdo não deixa mais o pulso dobrar além de ~45°: o cotovelo acompanha a mão (engatilhar, pôr cartucho, segurar a bomba).', 'Escopeta, fuzil e sniper ficam **mais perto do corpo**, com a coronha no ombro (fora da tela) — antes dava para ver a coronha inteira.', 'Na recarga a escopeta gira em volta da coronha (presa no ombro), não do punho.'] },
      { icone: '🧍', nome: '3ª pessoa', itens: ['A mão que engatilha a pistola também vai por cima do ferrolho (antes ficava atrás da arma).'] },
    ],
  },
  {
    id: '0.38', versao: 'v0.38', data: '27/11/2026', titulo: 'Desempenho: mais à frente, menos dos lados',
    destaques: [
      { tag: 'Desempenho', titulo: 'Inimigos leves de longe', texto: 'Cada inimigo era desenhado com **~90 pecinhas** — e os das ilhas em volta, quase invisíveis na neblina, custavam **~800 desenhos por quadro**. Agora, de longe, eles viram só a **cápsula do corpo** (mesma cor e silhueta) e somem além da neblina: menos desenhos por quadro. Somado ao corte das laterais, foram de **~710 para ~290 desenhos por quadro** no teste.' },
      { tag: 'Gráficos', titulo: 'Resolução automática', texto: 'Se o FPS cair abaixo de 28, a escala de renderização **desce sozinha** (até 40% da tela) e volta aos poucos quando sobra folga. Dá para desligar em **Gráficos → Resolução automática**.' },
    ],
    secoes: [
      { icone: '👁', nome: 'Mais à frente, menos dos lados', itens: ['O que está **na frente** da câmera aparece até a neblina; nas **laterais** da tela (e atrás) o alcance cai para ~45% — ao virar, aparece.', 'Navegando, o mapa carrega também **um trecho à frente da proa**.', 'Fundo do mar só é desenhado perto (a água funda quase não deixa ver), a não ser com o mar seco; destroços soltos somem depois de ~120 m.', 'Inimigos viram cápsula a partir de ~36 m (era 48 m).'] },
      { icone: '⚡', nome: 'Desempenho', itens: ['Com a luneta/mira o detalhe dos inimigos vai mais longe (o zoom conta).', 'Câmera de reflexo (Reflexos: alta): uma foto a cada 2,5 s, um lado a cada 3 quadros e alcance menor — com FPS baixo ela redesenhava o mundo em ~3 de cada 4 quadros.'] },
    ],
  },
  {
    id: '0.37', versao: 'v0.37', data: '26/11/2026', titulo: 'Raridade de armas e mãos arrumadas',
    destaques: [
      { tag: 'Armas', titulo: 'Raridade 1★ a 4★', texto: 'Cada arma achada vem com **1 a 4 estrelas**: mais estrelas = **mais dano** (até +32%) e **mais precisão**. Zonas mais longe dão armas mais estreladas. Achou a mesma arma com mais estrelas? A sua **melhora**.' },
      { tag: 'Animação', titulo: 'Engatilhar a pistola', texto: 'Na recarga da pistola em 1ª pessoa a mão esquerda **puxa o ferrolho para trás** e solta — ele bate para a frente.' },
    ],
    secoes: [
      { icone: '★', nome: 'Raridade', itens: ['1★ comum · 2★ +10% · 3★ +20% · 4★ +32% de dano; a mira também abre menos.', 'As estrelas aparecem na caixa, na barra, no inventário e na arma largada no chão (ela guarda as estrelas).'] },
      { icone: '🔫', nome: 'Escopeta nova', itens: ['**Modelo 3D novo da escopeta** (bomba de madeira, coronha entalhada, cano duplo): a bomba desliza de verdade ao bombear.', 'Pegada certa na coronha reta e mão de apoio em volta da bomba.', '**Recarga cartucho a cartucho**: o personagem põe **um cartucho por vez** na janela, só os que faltam — 1 cartucho ≈ 1 s, vazia ≈ 2,9 s. Só bombeia se estava vazia. **Atirar no meio** termina o cartucho da mão e para (os já colocados ficam).'] },
      { icone: '🖐', nome: '1ª pessoa', itens: ['Rifle e escopeta: punho mais fino — os dedos **não atravessam mais** a coronha.', 'Pistola: o carregador não fica mais saindo pelo punho.'] },
      { icone: '🧍', nome: '3ª pessoa', itens: ['O pulso gira de verdade: pistola em **baixo-pronto** apontando para a frente (antes apontava para o chão) e rifle atravessado no corpo (antes apontava para trás).', 'A **mão esquerda segura a arma** (rifle, escopeta e pistola na mira).', '**Recarga nova**: a arma sobe na frente do peito, o carregador cai, a mão vai ao cinto e volta; a pistola é engatilhada, o tambor do revólver abre, a escopeta bombeia.'] },
    ],
  },
  {
    id: '0.36', versao: 'v0.36', data: '26/11/2026', titulo: 'Caixas balanceadas',
    destaques: [
      { tag: 'Loot', titulo: 'Caixas consistentes', texto: 'Toda caixa agora tem uma **base garantida** (munição + comida); o resto (curativo, cartuchos, arma) cresce **aos poucos** de zona em zona. Acabou a caixa com 3 balas do lado de uma com arma, e o salto enorme da zona militar para a seguinte.' },
      { tag: 'Ilha inicial', titulo: '5 caixas espalhadas', texto: 'A ilha inicial tem **5 caixas em volta da ilha** e o kit de começo vem **dividido entre elas**: uma arma de fogo (**pistola ou revólver**, sorteado), martelo e curativos, e comida. Com **4 jogadores ou mais** vêm **pistola E revólver**.' },
    ],
    secoes: [
      { icone: '📦', nome: 'Loot', itens: ['Chance de arma sobe suave: **22% → 28% → 34% → 44% → 54%** (naufrágio +8%).', '**Ilhas piratas**: metade das armas achadas é **pistola ou revólver** — arma de fogo simples aparece bem mais (de ~3% para ~13% das caixas na primeira zona).', 'Arma achada já vem com munição própria (cartuchos para escopeta).', 'Zonas avançadas dão mais comida e sorteios extras; kit médico a partir da zona militar.', 'Caixotes da seca: sempre munição + comida.'] },
    ],
  },
  {
    id: '0.35', versao: 'v0.35', data: '26/11/2026', titulo: 'Canhões soldáveis e encaixe na mira',
    destaques: [
      { tag: 'Construção', titulo: 'Mirou na bolinha, encaixou', texto: 'Carregando uma peça, **mire num ponto de encaixe** da jangada: a peça vai **direto para a posição certinha** (em cima ou do lado) e fica travada ali, pronta para **soldar**.' },
      { tag: 'Naval', titulo: 'Canhão é peça, não item', texto: 'Canhões (improvisado e de ferro) **não vão mais para a mochila**: ficam **deitados na areia do fundo do mar** (ou aparecem na sua frente quando vêm de recompensa). **Carregue até a jangada e solde**, como a torreta-arpão.' },
    ],
    secoes: [
      { icone: '🎯', nome: 'Mira', itens: ['Retícula nova: **só um círculo simples**, sem ponto no meio, em 1ª e 3ª pessoa.'] },
    ],
  },
  {
    id: '0.34', versao: 'v0.34', data: '26/11/2026', titulo: 'Menos engasgos',
    secoes: [
      { icone: '⚙', nome: 'Desempenho', itens: ['**Reflexo em tempo real**: desenha um lado do cubo por quadro (antes a cena inteira 6× de uma vez a cada 0,8 s — um engasgo periódico).', '**Ilhas novas** carregam mais leve: altura do fundo do mar **~9× mais rápida**, texturas e corpo dos inimigos reaproveitados, caixas iguais com a mesma geometria.', 'Materiais de cada trecho novo são **compilados em segundo plano** antes de aparecer (o trecho carrega longe, na neblina).', 'Sem a checagem de erro de shader, que travava o quadro esperando cada compilação.', '**Vazamento de memória**: ilhas e naufrágios que saíam do alcance não liberavam a memória de vídeo — numa viagem longa ela ia enchendo.', 'Sombras de objetos novos não forçam mais recompilar materiais compartilhados.'] },
    ],
  },
  {
    id: '0.33', versao: 'v0.33', data: '26/11/2026', titulo: 'Build refeita, solda em grafo e agachar',
    destaques: [
      { tag: 'Construção', titulo: 'Solda peça com peça', texto: 'Cada peça fica soldada **nas peças que ela toca**. Se uma peça quebrar e **partir a jangada**, o pedaço que ficou sem ligação **se solta inteiro**: a fatia continua soldada e boia separada.' },
      { tag: 'Movimento', titulo: 'Agachar', texto: 'Segure **[Ctrl]** para agachar, com animação de **abaixar e levantar**. Anda mais devagar e só levanta se tiver espaço em cima.' },
    ],
    secoes: [
      { icone: '🔨', nome: 'Build', itens: ['**Roda do mouse aproxima e afasta** a peça carregada; Shift+roda ou **[E]** gira 15°, **[C]** inclina 15°.', 'O giro fica **preso à jangada** (a peça vira junto com ela) e o gizmo gira sempre nos eixos da jangada.', '**Hitbox certa em peça girada**: o contorno verde e a caixa de pegar seguem o giro da peça; peça soldada inclinada ganha colisão justa (antes virava uma caixa enorme e invisível).', '**Clicar pega**: o alcance é medido até a peça (antes era até o centro, e peças grandes não pegavam).', 'Mais leve: a mira não testa mais a malha inteira do mar nem todas as ilhas a cada quadro.', 'Build assistida: encaixe **não pula** entre pontos vizinhos e solda mesmo com a peça exatamente rente.'] },
      { icone: '🪵', nome: 'Peças novas', itens: ['**Prancha de madeira 6×2** e **Madeira 5×3** boiando no mar.'] },
      { icone: '⚔', nome: 'Combate em 3ª pessoa', itens: ['**Ataque pesado com animação própria**: arma bem alta atrás do ombro na carga, pulinho de impulso, pancada diagonal avançando e segura o impacto.', 'Cortes, estocada e gancho com **preparação, avanço e retorno** (antes eram só um vaivém).'] },
      { icone: '🌊', nome: 'Mar', itens: ['Seca um pouco mais longa: **55 → 70 s**.', 'Eventos aleatórios **mais frequentes** (intervalo 100–165 s, antes 130–210).', 'Saiu o aviso de **"ondas grandes"** (e a ondulação que ele anunciava).', 'Canhão improvisado no fundo da seca **um pouco mais comum**.'] },
    ],
  },
  {
    id: '0.32', versao: 'v0.32', data: '25/11/2026', titulo: 'Vela nova, caixas e itens no chão',
    secoes: [
      { icone: '⛵', nome: 'Vela', itens: ['**Corrigida**: a borda de cima fica presa na verga (antes ela se descolava e sacudia solta, pior com a vela baixada).', '**Mais detalhada**: painéis costurados, faixa vermelha com emblema, linha de rizo, reforços e corda de borda; barriga de vento de verdade.', 'Baixada, ela fica **enrolada e amarrada** embaixo da verga. Escotas ligam os cantos ao convés e amantilhos seguram a verga.'] },
      { icone: '📦', nome: 'Caixas', itens: ['**Janela nova**: cartões com ícone, cor de raridade, estrelas e quantidade; animação ao abrir e ao pegar.', '**Pegar tudo** com um botão ou com [E].', 'A caixa **estoura ao abrir**: poeira, brilho dourado e um tranco; a janela aparece depois que a tampa abre.'] },
      { icone: '🎒', nome: 'Itens largados', itens: ['Aparecem com o **modelo do item** (a arma, a bandagem, o kit, o colete, o peixe, o canhão...) deitados no chão, no lugar do saquinho com anel amarelo.', 'Um brilho branco pisca de vez em quando para dar para achar.'] },
      { icone: '✨', nome: 'Correção', itens: ['Com o reflexo em **tempo real** a tela podia ficar **preta** quando havia itens no chão (o reflexo lia a própria imagem). Agora só a jangada usa o reflexo em tempo real; os outros metais refletem o céu.'] },
    ],
  },
  {
    id: '0.31', versao: 'v0.31', data: '25/11/2026', titulo: 'Colete balístico',
    destaques: [
      { tag: 'Item novo', titulo: 'Colete balístico', texto: 'Só na **Zona Militar**, **um por ilha** (numa das caixas). Vestido, corta **metade do dano de tiros** — só projéteis: explosões, canhão, morteiro e golpes passam normal. **Não se gasta**: vestiu, fica.' },
    ],
    secoes: [
      { icone: '🦺', nome: 'Colete', itens: ['Aparece **vestido no personagem** (os aliados também veem) e o indicador ⛨ Colete fica ao lado da vida.', 'Pegou um sem estar vestido: **veste sozinho**. Um extra vai para a mochila — dá para largar para um aliado.'] },
    ],
  },
  {
    id: '0.30', versao: 'v0.30', data: '25/11/2026', titulo: 'Inimigos armados balanceados',
    secoes: [
      { icone: '🔫', nome: 'Inimigos armados', itens: ['**Não atiram mais através de paredes**: a linha de visão é conferida em cada tiro (os piratas no convés atiravam através das paredes da jangada). O tiro do atirador de elite também para na parede.', '**Erram bem mais**: a pontaria começa ruim e melhora enquanto eles te veem (~1,6 s); perde mais com a distância e quando você anda ou corre. Tiro errado passa longe.', '**Dano por zona**: na **Zona Pirata** os tiros tiram 55–70% do dano normal; **Zona Militar 78%**; Zona 51 100%.', 'Pistoleiro pirata: 13 → **9** de dano (≈5 na Zona Pirata). Soldado e agente com pontaria menor.'] },
    ],
  },
  {
    id: '0.29', versao: 'v0.29', data: '25/11/2026', titulo: 'Seis eventos novos',
    destaques: [
      { tag: 'Evento', titulo: 'Águas-vivas bioluminescentes', texto: 'O céu escurece e dezenas de **águas-vivas brilhando** cercam a jangada, com o mar cintilando em volta. Lindo — mas quem cair na água leva queimadura.' },
      { tag: 'Seca', titulo: 'Galeão antigo', texto: 'Às vezes a seca revela um **galeão enorme enterrado na areia**. Entre pelo rombo do casco, passe pelas **armadilhas** e pelos **piratas-fantasma** e pegue o tesouro antes de a água voltar.' },
      { tag: 'Seca', titulo: 'Desembarque militar', texto: 'Da Zona Militar em diante, um **helicóptero** deixa **soldados de rapel** no fundo do mar para cercar a jangada encalhada.' },
    ],
    secoes: [
      { icone: '🌫', nome: 'Neblina', itens: ['Visão de ~20 m e **pedras escondidas** no caminho: bater numa estraga uma peça e quase para a jangada. Desvie com a vela.', 'Um **saco com loot raro** boia no meio da neblina.'] },
      { icone: '🏕', nome: 'Acampamento abandonado', itens: ['Numa ilha vazia à frente: barraca, fogueira apagada e **loot no chão**…', '…cercado de **armadilhas** (placas de espinhos e de dardo) e com um **baú-mímico** que acorda e morde.'] },
      { icone: '🏜', nome: 'Tempestade de areia', itens: ['Na seca: vento forte que **empurra**, areia no ar e visão curta.', 'O vento **desenterra sacos de loot** pela seca.'] },
      { icone: '🎲', nome: 'Frequência', itens: ['Na seca sai **no máximo um** evento (galeão 32%, areia 28%, desembarque 30% só da Zona Militar em diante).', 'Os eventos do mar entram no sorteio normal (águas-vivas um pouco mais raras; acampamento só com ilha vazia à frente).'] },
    ],
  },
  {
    id: '0.28', versao: 'v0.28', data: '25/11/2026', titulo: 'Mar mais calmo entre eventos',
    secoes: [
      { icone: '🌊', nome: 'Eventos do mar', itens: ['**Mais tempo entre eventos**: 2 min 10 s a 3 min 30 s depois do fim do anterior (antes 1 a 2 min).', 'O primeiro evento vem **50–90 s** depois da partida (antes 20–40 s).', 'Às vezes (10%) o mar fica quieto por mais um tempo.'] },
    ],
  },
  {
    id: '0.27', versao: 'v0.27', data: '25/11/2026', titulo: 'Mar gigante',
    destaques: [
      { tag: 'Eventos', titulo: 'Onda gigante de verdade', texto: 'A onda gigante virou uma **muralha de água de 16 a 24 m** (de propósito, fora da escala real), com espuma só na crista. A jangada sobe a parede inclinando bem mais.' },
      { tag: 'Eventos', titulo: 'Redemoinho colossal', texto: 'O redemoinho ficou **2 a 3× maior** (140–190 m de raio) e **muito mais fundo** (funil de 25–35 m), puxando mais forte. Perto das ilhas a água volta ao nível normal, então nenhuma ilha fica pendurada no buraco.' },
      { tag: 'Seca', titulo: 'Canhões e arpões no fundo do mar', texto: 'Canhões e a torreta-arpão **não saem mais de caixas**: ficam **jogados no chão da seca**, meio enterrados, com um **anel dourado** em volta. Pegue com [E].' },
    ],
    secoes: [
      { icone: '✨', nome: 'Reflexos', itens: ['Nova seção **Reflexos** nos Gráficos: Desligados, Só o céu, **Tempo real** (a cena em volta da jangada aparece refletida) e Tempo real ultra.', '**Metais refletem** de verdade: armas, canhões e peças de ferro.', '**Jangada molhada**: na chuva a madeira escurece, fica lisa e brilhante e surgem **poças** no convés refletindo o céu; no sol ela **seca aos poucos** (~45 s). Dá para desligar.'] },
      { icone: '🌧', nome: 'Chuva', itens: ['**Chuva nova**: gotas em **riscos** compridos, caindo rápido e inclinadas pelo vento (antes eram pontinhos que pareciam neve).', '**Respingos** onde a chuva bate na água e no convés; quanto mais forte a tempestade, mais grossa a chuva.'] },
      { icone: '🐟', nome: 'Peixes-voadores', itens: ['Bem mais **raros** (~1/5 da chance dos outros eventos).', '**Modelo novo**: dorso azul e barriga prateada, olhos grandes, "asas" com raios, nadadeiras e cauda bifurcada.'] },
      { icone: '⚡', nome: 'Raios', itens: ['Raios **muito mais visíveis**: tronco grosso com brilho, **galhos**, clarão na nuvem e no impacto, faíscas e 2–3 piscadas como raio de verdade.', 'Nas tempestades e no redemoinho os relâmpagos agora mostram o **raio caindo no mar** ao longe.'] },
      { icone: '💣', nome: 'Canhões e arpão', itens: ['Canhão improvisado em qualquer lugar do fundo; **canhão de ferro** do meio da rota em diante; **torreta-arpão** a partir da 2ª região (rara antes).'] },
    ],
  },
  {
    id: '0.26', versao: 'v0.26', data: '25/11/2026', titulo: 'Piratas nadadores e combate vivo',
    destaques: [
      { tag: 'Piratas', titulo: 'Piratas nadam', texto: 'Um golpe forte, um chute ou um pesado podem **jogar o pirata no mar**. Ele **nada de volta e escala a borda**. Se a jangada for embora rápido, ele fica para trás e afunda.' },
      { tag: 'Chefe da seca', titulo: 'Águas-vivas do escafandrista', texto: 'Nova habilidade: ele **arremessa águas-vivas** onde você está (5 quando furioso). Elas ficam no chão ~7 s; encostar deixa você **lento e perdendo 4 de vida por segundo** por 4 s.' },
    ],
    secoes: [
      { icone: '🏴‍☠️', nome: 'Piratas', itens: ['Corrigido o pirata que **teleportava para o meio da jangada** quando uma onda passava: agora ele só volta para o ponto de convés mais perto.', 'Piratas **nadam** quando caem no mar e sobem de volta pela borda.', 'Piratas atiradores também são **empurrados** pelos golpes.'] },
      { icone: '🤿', nome: 'Escafandrista', itens: ['O **jato que cega** agora funciona: acerta em qualquer ponto do caminho (antes só valia o ponto final da mira) e te empurra.', 'Nova habilidade **Águas-vivas** (lentidão + 4 de vida/s por 4 s), com ícone 🪼 na tela.'] },
      { icone: '⚔', nome: 'Combate', itens: ['Inimigos **reagem a cada golpe**: o corpo é jogado para o lado de onde veio o golpe, torce, os braços soltam e ele amassa com o impacto.', 'Golpe **pesado** ou **final do combo** que entra limpo **derruba**: cai de costas, quica e levanta.', 'Golpes fortes jogam o corpo bem mais que os fracos; chefes reagem menos.'] },
    ],
  },
  {
    id: '0.25', versao: 'v0.25', data: '25/11/2026', titulo: 'Cutscene revisada',
    secoes: [
      { icone: '🚁', nome: 'Cutscene de abertura', itens: ['**Mais calma** (~35 s): cada fala fica na tela tempo suficiente para ler e a queda dura mais.', 'Falas **revisadas** em português.', 'Corrigido o **congelamento no fim**: a luz da explosão da queda obrigava o jogo a recompilar os gráficos quando a cutscene acabava.', 'Se o mouse soltar durante a cutscene, aparece o aviso **"Clique na tela para controlar a câmera"**.'] },
    ],
  },
  {
    id: '0.24', versao: 'v0.24', data: '24/11/2026', titulo: 'A queda do helicóptero',
    destaques: [
      { tag: 'Cutscene', titulo: 'Abertura: o voo 47', texto: 'Toda partida começa num **helicóptero de resgate com todos os jogadores da sala**. Um raio acerta o rotor, ele cai em espiral e vocês despencam na ilha. Você **acorda em 1ª pessoa** ao lado dos destroços. Espaço ou clique pula.' },
      { tag: 'Mar', titulo: 'Ondas do norte e jangada colada na água', texto: 'As ondas agora **vêm só do norte**, a jangada **acompanha a água sem atraso** e, no multiplayer, todos usam **o relógio do servidor**: as ondas são iguais para todo mundo.' },
    ],
    secoes: [
      { icone: '🗺', nome: 'Zonas', itens: ['Ao entrar numa zona nova (**Zona Pirata, Zona Militar, Zona 51**) o nome aparece no meio da tela **na fonte do logo**, com fade in e fade out — inclusive ao acordar na ilha.', 'Saiu a **etiqueta fixa da zona** no topo da tela e o aviso grande no painel.'] },
      { icone: '🚁', nome: 'Ilha inicial', itens: ['**Destroços do helicóptero** na beira da ilha, pegando fogo e soltando fumaça (a cauda caiu na água).'] },
      { icone: '🌊', nome: 'Mar', itens: ['Ondas **só do norte**, num leque estreito.', 'Perto das ilhas a água é rasa e as ondas **perdem força**.', 'A jangada **sobe e desce junto com a onda** (antes chegava atrasada).', 'Multiplayer: **relógio acertado pelo servidor** e jangada **prevista entre pacotes** (sem trancos nem atraso por ping).'] },
      { icone: '🌀', nome: 'Ondas gigantes', itens: ['Onda gigante e ondas da tempestade **também vêm do norte**: dá para vê-las chegando pela proa.', 'Frente **mais íngreme** (parede de água) e encosta longa atrás.', 'A jangada **sobe a onda de verdade** em vez de ser engolida e subir depois.'] },
      { icone: '💧', nome: 'Enchente inicial', itens: ['A água **sobe suave** (sem pular para o nível máximo).', 'O chão da ilha **não some mais de uma vez**: fica visível debaixo da água rasa.', 'Para quem não é host a água **acompanha o host sem degraus**.'] },
    ],
  },
  {
    id: '0.16', versao: 'v0.16', data: '24/11/2026', titulo: 'BIG UPDATE: Zonas, Leviatã, Twins e 30 ilhas novas',
    destaques: [
      { tag: 'Mundo', titulo: 'Três zonas e 30 ilhas', texto: '**Zona Pirata** (fácil), **Zona Militar** (médio) e **Zona 51** (difícil), cada uma com **10 modelos de ilha** — construções, cômodos, tamanhos, cores e inimigos próprios. As ilhas agora são **morros de verdade**: dá para **subir a pé na seca** e a jangada **desvia sozinha** em vez de atolar.' },
      { tag: 'Fim da jornada', titulo: 'Plataforma Leviatã', texto: 'O SOS leva a uma **plataforma gigantesca de 4 andares** (topo a 53 m da água). Cada andar tem um **chefe com tema e habilidades próprias**; a escada do próximo andar só abre quando ele cai.' },
      { tag: 'Fim de jogo', titulo: 'Coordenadas do abrigo e os Twins', texto: 'Vencida a Leviatã, o rádio revela **o abrigo**: navegação **360°**, marcador na tela e o mar **não seca mais**. No caminho, **dois navios lendários** cercam a jangada pelos dois lados — afunde os dois para atracar.' },
      { tag: 'Batalha naval', titulo: 'Navio pirata invadível', texto: 'Navios com **colisão de verdade**: anda no convés, sobe pelas **escadas de corda** e o navio te leva junto. O de abordagem **encosta e baixa uma prancha**. Novo **canhão de ferro** e canhão improvisado bem mais cedo.' },
      { tag: 'Inimigos', titulo: 'Estilo e chefes furiosos', texto: 'Roupas e acessórios com **variações por tipo**, 4 inimigos novos na Zona 51, chefes com **mira preditiva**, **fúria abaixo de 50%** e combos. Efeitos de acerto, estouro e poeira por toda parte.' },
      { tag: 'Mar', titulo: 'Mar bem mais movimentado', texto: 'Eventos **a cada ~1–2 min**, tempestade com **ondas de 7–11 m**, seca de **55 s** e, na zona pirata, **torres de tralha e barracos de sucata** no meio do mar.' },
    ],
    secoes: [
      { icone: '🗺', nome: 'Zonas', itens: ['**Zona Pirata · fácil** (até ~1,7 km): piratas, duelistas, pistoleiros e bombardeiros.', '**Zona Militar · médio** (~1,7 a 2,55 km): soldados, escopeteiros, elites e brutamontes.', '**Zona 51 · difícil** (a partir de ~2,55 km): **Agente, Cientista louco, Mutante e Ciborgue**; a Leviatã só aparece aqui.', 'Zona e dificuldade no topo da tela, **aviso grande** ao entrar e céu/neblina com tom próprio.'] },
      { icone: '🏝', nome: 'Ilhas novas', itens: ['Ilhas viraram **morro contínuo**: platô, dunas na beira e encosta suave até o fundo (acabaram os discos). Formatos variados: alongada, com lóbulos, rochosa.', '**Pirata**: Cabana, Acampamento, **Vila** (3 casebres, poço, varal, canoa), **Taverna do Caolho**, **Rochedo do Farol** (sobe na galeria), **Praia do Naufrágio** (entra pelo rombo), **Ilha da Caveira**, Forte de Troncos, **Bateria de Canhões** e Forte de Sucata.', '**Militar**: Vigia, Bunker, **Radar**, **Heliponto**, **Quartel** (beliches), **Depósito** (contêineres), **Trincheiras** (ninho de metralhadora), **Artilharia**, **Torre de Comunicações** e a **Base Militar** gigante com a torre-espiral.', '**Zona 51**: Laboratório, **Cratera do OVNI**, **Observatório**, **Criogenia**, **Campo de Antenas**, **Reator**, **Quarentena**, **Monólito**, Bunker Restrito e a Base da Zona 51.', 'Tralha na praia de cada ilha: troncos, botes virados, barris, ouriços tcheco, placas e cristais.', 'Zona Pirata: **torres de tralha** e **barracos sobre palafitas** no meio do mar, com 1–2 inimigos e um caixote.'] },
      { icone: '⛵', nome: 'Jangada e navegação', itens: ['A jangada **desvia aos poucos** antes do raso (escorrega para o lado, não atola); parada perto da praia não é empurrada.', '**Controle 360°** no fim de jogo, com **marcador do abrigo** (seta e distância).', '**Ilha de resgate** com farol, posto de resgate, heliporto e cais.'] },
      { icone: '🛢', nome: 'Leviatã · 4 chefes', itens: ['**Soldador** (1º andar): maçarico em cone e poças de metal derretido.', '**Dr. Gás** (2º): nuvem tóxica e válvulas que soltam jatos.', '**Perfurador** (3º): investida da broca e tremor triplo.', '**Faísca** (topo): raios nos anéis azuis e salto relâmpago nas suas costas.', 'A barra de chefe mostra o chefe **do seu andar**.'] },
      { icone: '⚓', nome: 'Batalha naval', itens: ['Navio pirata com **colisão**, escadas de corda nos dois costados e convés que te leva junto; colide com jangada, ilhas e outros navios.', 'Abordagem **encosta de lado e baixa a prancha**; invadiu, a tripulação defende o convés.', '**Twins** (Rubro e Abissal): ficam em lados opostos, **bordada dupla**, **morteiro** ao trocar de posição, o que sobra fica furioso; deixam **loot lendário** e um canhão de ferro.', 'Efeitos: coluna d\'água, coroa de borrifo, esteira, navio afundando em chamas e **números de dano**.'] },
      { icone: '💣', nome: 'Canhões e destroços', itens: ['**Canhão improvisado bem mais cedo** (~24% das caixas, ~50% dos naufrágios, às vezes enterrado na seca).', 'Novo **canhão de ferro**: recarga 4,5 s e bala **~2× mais forte**.', '**Plataforma 6 × 6** bem menos rara e um pouco mais de paredes boiando.'] },
      { icone: '🌊', nome: 'Mar e eventos', itens: ['Primeiro evento em **20–40 s**, depois a cada **~1–2 min**; "mar quieto" quase nunca.', 'O furacão saiu: ficou o **redemoinho**, que gira e cospe a jangada (ninguém voa).', '**Tempestade de ondas gigantescas** (7–11 m) com chuva e raios — a jangada sobe a montanha com todo mundo a bordo.', 'Mar ensolarado mais agitado; ondas grandes não arrastam ninguém para fora.', '**Seca de 55 s** (mar cheio 2 min 30 s). O **escafandrista** (38% das secas) surge quando a água termina de baixar, **nunca na primeira seca**.', 'Kraken e navio-fantasma a partir de ~700 m; **SOS** com mais chance (até 3 por partida); invasões e batalhas navais mais frequentes.'] },
      { icone: '🎭', nome: 'Inimigos e chefes', itens: ['**2 a 4 variações** de roupa por tipo; chapéus novos (boina e capuz), coletes, jalecos, capas, mochilas e papagaios.', 'Chefes mais detalhados (maçarico com faíscas, frascos brilhando, broca girando, bobina com arcos, fita de balas, cilindros com bolhas).', 'Chefes com **mira preditiva**, **fúria** abaixo de 50% e **combos**.'] },
      { icone: '⚔', nome: 'Combate e efeitos', itens: ['Golpe com **ímã de alvo** e passo até o inimigo; combo mais rápido e clique guardado por mais tempo.', '**Faíscas e pedacinhos** da cor do inimigo a cada acerto, estouro com clarão ao cair e poeira na esquiva.'] },
      { icone: '👥', nome: 'Multiplayer', itens: ['Você **vê a arma de cada parceiro** na mão, trocando junto, com **clarão** no tiro.', 'O SOS agora aparece **para todos**.'] },
      { icone: '🛠', nome: 'Correções', itens: ['Inimigos **não perseguem mais através do chão/teto**; o alerta de um não acorda os de outro andar.', 'Depois das coordenadas do abrigo o mar **não seca mais** (nada de batalha interrompida).'] },
    ],
  },
  {
    id: '0.15', versao: 'v0.15', data: '24/11/2026', titulo: 'Novidades e plataformas grandes',
    destaques: [
      { tag: 'Menu', titulo: 'Aba Novidades', texto: 'O menu principal ganhou esta aba com **as notas de todas as atualizações**, da v0.1 até agora. O selo **NOVO** aparece sempre que sai um update.' },
      { tag: 'Construção', titulo: 'Plataformas grandes no mar', texto: 'A **plataforma de madeira 6 × 6 m** da ilha inicial agora também aparece **boiando no mar**. É rara (mais ou menos uma a cada 1 km), mas encaixa direto nos espaços do convés.' },
    ],
    secoes: [
      { icone: '📜', nome: 'Menu', itens: ['Aba **Novidades** com o histórico de versões; a mais nova fica aberta.', 'Selo **NOVO** ao lado da aba até você abrir a versão atual.'] },
      { icone: '🔨', nome: 'Construção', itens: ['**Plataforma grande** (6 × 6 m) aparece rara entre os destroços do mar.'] },
    ],
  },
  {
    id: '0.14', versao: 'v0.14', data: '24/11/2026', titulo: 'Fortaleza, SOS e mar vivo',
    destaques: [
      { tag: 'Nova base', titulo: 'Complexo militar com torre-espiral', texto: 'Uma ilha enorme murada, com torres de vigia, radomes e antenas. No centro, um prédio fechado sobe em **espiral por 16 salas**, com 1 a 3 inimigos em cada, até uma **esfera gigante** no topo: a arena do chefe da minigun, cheia de covers.' },
      { tag: 'Novo evento · fim da jornada', titulo: 'SOS: plataforma de petróleo', texto: 'Perto do fim da rota, o rádio capta um pedido de socorro. É uma **isca**: a plataforma está tomada, sala por sala, com o chefe no teto. Limpe tudo e o estoque deles fica na sala de rádio.' },
    ],
    secoes: [
      { icone: '🌊', nome: 'Mar e maré', itens: ['A jornada **começa com o mar cheio**; a seca não vem mais logo na saída.', 'Ciclo mais curto: **150 s de mar cheio, 90 s de seca**.', '**Ondas grandes** de vez em quando.', 'A jangada **não encalha mais** do lado das ilhas e contorna em vez de travar.', 'Itens que boiavam agora **caem** quando a água desce.', 'Água bem mais realista no gráfico **Ultra**.'] },
      { icone: '⚓', nome: 'Batalha naval', itens: ['Navios **reagem ao canhão**: adernam, balançam, soltam lascas e tábuas.', 'Tripulação perto do impacto **leva dano**; o capitão desvia em zigue-zague.', 'Casco furado deixa o navio **mais lento**.', '**Canhão** aparece no loot bem mais cedo (~850 m).'] },
      { icone: '⚔', nome: 'Inimigos', itens: ['**Menos empurrão** nos golpes.', 'Piratas na jangada **não caem mais** no mar (nem "teleportam").', 'Na seca eles caem e **voltam escalando** a jangada.', 'Bases com inimigos **espalhados pelas salas**, sem amontoado.'] },
      { icone: '🔨', nome: 'Construção', itens: ['A colisão **acompanha o giro** da peça.', '**Pegar objetos** mirando em qualquer parte deles.', '**Paredes maiores** (mais largas e mais altas).', 'Escada da torre de sucata **funciona**.'] },
      { icone: '🧭', nome: 'Progressão e loot', itens: ['Progressão **bem mais lenta**: o mar é maior e mais vazio.', '**Eventos do mar** começam já no primeiro minuto.', 'Menos caixas na seca e **loot mais escasso**.', 'Fundo da seca mais limpo.'] },
      { icone: '🔊', nome: 'Sons', itens: ['Tiro novo do **rifle de precisão** (com eco) e da **pistola**.', 'Som de **recarga da pistola** (recarga agora em 1,5 s).'] },
    ],
  },
  {
    id: '0.13', versao: 'v0.13', data: '23/11/2026', titulo: 'Facções e estruturas no mar',
    secoes: [
      { icone: '⚔', nome: 'Inimigos', itens: ['**Inimigos novos por facção** (piratas, soldados, sucateiros).', 'Piratas **descem a pé na seca** para caçar a jangada.', 'O Caranguejo-Rei saiu do jogo.'] },
      { icone: '🏗', nome: 'Mundo', itens: ['**Estruturas no meio do mar**: torre de sucata com morteiro e prédio afundado e inclinado.'] },
    ],
  },
  {
    id: '0.12', versao: 'v0.12', data: '23/11/2026', titulo: 'Chefes com habilidades',
    secoes: [
      { icone: '👑', nome: 'Chefes', itens: ['**Habilidades novas** para os chefes.'] },
      { icone: '⚓', nome: 'Jangada', itens: ['**Torreta-arpão** vira uma peça física para soldar no convés.', '**Arpão** no lugar do gancho.'] },
      { icone: '🩹', nome: 'Balanceamento', itens: ['**Menos curativos** no loot.'] },
    ],
  },
  {
    id: '0.11', versao: 'v0.11', data: '23/11/2026', titulo: 'Combate cadenciado',
    secoes: [
      { icone: '⚔', nome: 'Combate', itens: ['Combate **mais cadenciado**, com guarda depois do choque de armas.', 'Inimigos **mais espalhados e mais resistentes**.'] },
      { icone: '⛵', nome: 'Jangada', itens: ['Leme **pesado**: a jangada vira aos poucos.'] },
    ],
  },
  {
    id: '0.10', versao: 'v0.10', data: '23/11/2026', titulo: 'Até 6 náufragos e o Metralhador',
    secoes: [
      { icone: '👥', nome: 'Multiplayer', itens: ['Salas de **até 6 jogadores** com dificuldade que escala.'] },
      { icone: '👑', nome: 'Chefes', itens: ['Chefe **Metralhador** com minigun.', '**Chefes da seca** (escafandrista amaldiçoado).', 'Kraken novo.'] },
      { icone: '🌊', nome: 'Mar', itens: ['Raios com **ondas gigantes**.', 'Nadar **gasta estamina**.', 'Defesa e parry melhores.'] },
    ],
  },
  {
    id: '0.9', versao: 'v0.9', data: '23/11/2026', titulo: 'Criaturas do mar',
    secoes: [
      { icone: '🐙', nome: 'Eventos do mar', itens: ['**Kraken**, **tubarões**, **peixes voadores**, **tempestade de raios** e **navio-fantasma**.', 'Naufrágio no redemoinho do furacão.'] },
      { icone: '👥', nome: 'Multiplayer', itens: ['**Inimigos sincronizados** (o host simula).'] },
      { icone: '🎒', nome: 'Inventário', itens: ['Arrastar itens, **largar no mundo** e trava do corpo na câmera.'] },
      { icone: '🎨', nome: 'Menu', itens: ['Menu principal e tela de personagem refeitos.', 'Esquiva mais curta e animação do ataque carregado.'] },
    ],
  },
  {
    id: '0.8', versao: 'v0.8', data: '22/11/2026', titulo: 'IA justa e HUD limpo',
    secoes: [
      { icone: '⚔', nome: 'Combate', itens: ['IA de combate **mais justa**: os inimigos se revezam e esperam a vez.'] },
      { icone: '🖥', nome: 'Interface', itens: ['**HUD mais limpo**.', 'Barra de inventário com **teclas configuráveis**.'] },
    ],
  },
  {
    id: '0.7', versao: 'v0.7', data: '22/11/2026', titulo: 'Bases variadas e construção de verdade',
    secoes: [
      { icone: '🏝', nome: 'Mundo', itens: ['**Bases variadas** pela distância e a primeira **base militar** com soldados.', 'Caixotes na seca.'] },
      { icone: '🔨', nome: 'Construção', itens: ['**Peças de construção de verdade** e **escada de mão**.'] },
      { icone: '⚔', nome: 'Combate', itens: ['Cone de visão dos inimigos e morteiro sem tiro à queima-roupa.', '**Recuo** nas armas de fogo; FOV e sensibilidade por câmera.'] },
      { icone: '🍫', nome: 'Sobrevivência', itens: ['**Comidas com buffs**.'] },
      { icone: '👥', nome: 'Multiplayer', itens: ['Peça arrastada sincronizada, **invasão por abordagem** e eventos mais frequentes.'] },
    ],
  },
  {
    id: '0.6', versao: 'v0.6', data: '22/11/2026', titulo: 'Roupas e martelo 3D',
    secoes: [
      { icone: '👕', nome: 'Personagem', itens: ['**Roupas, chapéus e acessórios** para a pílula.', 'Rosto mais alto, na cabeça.'] },
      { icone: '🔨', nome: 'Armas', itens: ['**Martelo** com modelo 3D novo.', 'Mesma pegada de sabre para todas as armas brancas.'] },
      { icone: '🎞', nome: 'Animações', itens: ['Mãos 3D em 3ª pessoa e **nado de peito** em 1ª pessoa.'] },
    ],
  },
  {
    id: '0.5', versao: 'v0.5', data: '22/11/2026', titulo: 'Armas 3D, fortes de sucata e sons',
    secoes: [
      { icone: '🔫', nome: 'Armas', itens: ['**Pistola, revólver e rifle de precisão** com modelos 3D novos.', 'Mãos 3D realistas na 1ª pessoa que **seguram as armas direito**.'] },
      { icone: '🏝', nome: 'Mundo', itens: ['**Fortes de sucata** com torres de morteiro que desabam.', 'Acampamentos novos nas ilhas e **linha de visão** dos inimigos.'] },
      { icone: '⚔', nome: 'Combate', itens: ['**Combate de espadas** e torreta-gancho.'] },
      { icone: '🔊', nome: 'Sons', itens: ['**Efeitos sonoros**.'] },
      { icone: '⌨', nome: 'Controles', itens: ['**Teclas configuráveis** e build assistida.'] },
    ],
  },
  {
    id: '0.4', versao: 'v0.4', data: '21/11/2026', titulo: 'Tempestade forte',
    secoes: [
      { icone: '🌪', nome: 'Clima', itens: ['**Tempestade forte** e empurrão no furacão.', 'Nuvens sem o giro maluco.'] },
      { icone: '🎞', nome: 'Visual', itens: ['Animações novas em 3ª pessoa, pílula menor e **rosto animado**.', 'Otimização e modos do FSR.'] },
    ],
  },
  {
    id: '0.3', versao: 'v0.3', data: '21/11/2026', titulo: 'Batalhas navais e chat de voz',
    secoes: [
      { icone: '⚓', nome: 'Batalha naval', itens: ['**Canhão improvisado**, **navios piratas destrutíveis** e vida por peça da jangada.'] },
      { icone: '🎒', nome: 'Itens', itens: ['Loot que boia, **gancho**, **banjo que cura** e **martelo de conserto**.'] },
      { icone: '⚔', nome: 'Combate', itens: ['**Corpo a corpo elaborado**, mais rápido e variado.', 'Jogador caído no multiplayer.'] },
      { icone: '👥', nome: 'Multiplayer', itens: ['**Chat de voz** e navegador de servidores com senha.', 'Menu principal novo e logo **Jangatec**.'] },
      { icone: '🎥', nome: 'Imersão', itens: ['Opcional: tremor de câmera, profundidade de campo e desfoque de movimento.', 'Redemoinho no furacão.'] },
    ],
  },
  {
    id: '0.2', versao: 'v0.2', data: '21/11/2026', titulo: 'A pílula e as opções gráficas',
    secoes: [
      { icone: '💊', nome: 'Personagem', itens: ['**A pílula** vira o personagem; inimigos são **pílulas malvadas**.'] },
      { icone: '🔫', nome: 'Armas', itens: ['**Armas novas**, red dot, zoom e mira sobre o ombro.'] },
      { icone: '🖥', nome: 'Gráficos', itens: ['**Opções gráficas**, contador de FPS e upscaler estilo **FSR**.', 'Benchmark.'] },
    ],
  },
  {
    id: '0.1', versao: 'v0.1', data: '21/11/2026', titulo: 'O começo da jornada',
    secoes: [
      { icone: '🌊', nome: 'O oceano', itens: ['**Ciclo de maré**: o mar seca e enche.', '**Fundo do mar explorável** na seca.', 'Itens pesados afundam.'] },
      { icone: '⛵', nome: 'Jogo', itens: ['Construa a jangada, sobreviva à inundação e **zarpe**.', 'Eventos do mar, balanceamento e texturas.'] },
      { icone: '📱', nome: 'Plataformas', itens: ['**Controles de toque** e HUD novo.'] },
    ],
  },
];
export const NEWS_VERSION = PATCH_NOTES[0].id;

const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const md = (t) => esc(t).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');

function sections(p) {
  return `<div class="news-grid">${p.secoes.map((s) => `<section><h3>${esc(s.icone)} ${esc(s.nome)}</h3><ul>${s.itens.map((i) => `<li>${md(i)}</li>`).join('')}</ul></section>`).join('')}</div>`;
}

export function renderPatchNotes(root) {
  root.innerHTML = PATCH_NOTES.map((p, i) => {
    const head = `<span class="news-ver">${esc(p.versao)}</span><span class="news-title">${esc(p.titulo)}</span><span class="news-date">${esc(p.data)}</span>${i === 0 ? '<span class="news-now">Atual</span>' : ''}`;
    const hero = p.destaques ? `<div class="news-hero">${p.destaques.map((d) => `<article class="news-big"><span class="news-tag">${esc(d.tag)}</span><h3>${esc(d.titulo)}</h3><p>${md(d.texto).replace(/<b>/g, '<strong>').replace(/<\/b>/g, '</strong>')}</p></article>`).join('')}</div>` : '';
    return `<details class="news-patch"${i === 0 ? ' open' : ''}><summary>${head}</summary>${hero}${sections(p)}</details>`;
  }).join('');
}
