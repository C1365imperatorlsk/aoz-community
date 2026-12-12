const AOZEditorExtrasWords = {
  ka: {"destination": "შეტყობინების დანიშნულება", "main": "ძირითადი", "special": "სპეციალური", "destinations": ["პირადი ჩატი", "ალიანსის ჩატი", "ერის ჩატი", "ჯგუფის ჩატი", "სამყაროს პოსტზე პასუხი", "ალიანსის კედელი", "ალიანსის შექმნის განცხადება", "ალიანსის საბრძოლო ჩატი", "ალიანსის სწრაფი საბრძოლო ჩატი", "სამყაროს შეტყობინება"], "visible": "ხილული ტექსტი", "used": "თამაშის კოდი", "left": "დარჩენილია", "budget": "ზღვარი UTF-16 ერთეულებში", "limitsNote": "მოთამაშემ პირადი ჩატი და ალიანსის კედელი შეამოწმა. სხვა დანიშნულებების ყველა ზღვარი ჯერ პრაქტიკაში არ შემოწმებულა.", "unknownLimits": "თამაშის ფოსტისა და საჩუქრების ლიმიტები ჯერ დაუდასტურებელია.", "split": "დანაკარგის გარეშე დაყოფა", "splitTitle": "შეტყობინების ნაწილები", "splitHint": "თითოეული ნაწილი ინარჩუნებს საკუთარ გაფორმებას. ნაწილების ნომრები ცალკე ჩანს და არ კოპირდება.", "single": "ამ დანიშნულებას ერთი ტექსტი სჭირდება. შეამცირეთ შეტყობინება ან გაფორმება. ერთ ველში რამდენიმე ნაწილის ჩასმამ შეიძლება მისი შიგთავსი ჩაანაცვლოს.", "splitError": "ერთი სიმბოლო ან დაუყოფელი გაფორმებული ბლოკი ზღვარს აჭარბებს. შეამცირეთ გაფორმება.", "part": "ნაწილი {n}/{total}", "copyPart": "ნაწილის კოპირება", "more": "მეტის ჩვენება", "symbols": "სიმბოლოები და დეკორაციები", "symbolCategories": ["ბოლო", "რჩეულები", "საბრძოლო", "დეკორატიული", "ისრები", "ჩარჩოები და გამყოფები", "ემოჯი"], "symbolNote": "ეს 50 სიმბოლო თამაშის პირად ჩატში ჯგუფებად შემოწმდა. სხვა არხებში იერსახე და თავსებადობა შეიძლება განსხვავდებოდეს.", "insert": "ჩასმა", "favorite": "რჩეულებში დამატება", "unfavorite": "რჩეულებიდან მოშორება", "emptyRecent": "ბოლოს ჩასმული სიმბოლოები აქ გამოჩნდება.", "emptyFavorite": "რჩეულებში დასამატებლად გამოიყენეთ ☆.", "ready": "რედაქტირებისთვის მზა შაბლონები", "simplify": "გრადიენტის გამარტივება", "simplifyHint": "გამარტივება ფერთა ტონების რაოდენობას ამცირებს. წინა ვერსია გაუქმების ისტორიაში რჩება.", "simplified": "გრადიენტი მოთხოვნის მიხედვით გამარტივდა.", "templates": [["ალიანსის განცხადება", null], ["მოთამაშეთა გაწვევა", null], ["საბრძოლო ბრძანება", "⚔ საბრძოლო ბრძანება ⚔\nსამიზნე: [მიუთითეთ სამიზნე]\nშეკრება: [სერვერის დრო]\nიმოქმედეთ ბრძანებაზე!"], ["ალიანსის წესები", null], ["ღონისძიებისთვის მომზადება", "★ ღონისძიებისთვის მომზადება ★\nდასაწყისი: [სერვერის დრო]\nმოამზადეთ ჯარი და რესურსები.\nშეამოწმეთ ალიანსის მითითებები."], ["მილოცვა", "✦ გილოცავთ! ✦\nშესანიშნავი შედეგი და ძლიერი გუნდი!\nმადლობა ყველას წვლილისთვის!"], ["დეკორატიული სათაურები", "╔══ ✦ ალიანსი ✦ ══╗\n★ მნიშვნელოვანი შეტყობინება ★\n╚════════════╝"], ["ჩარჩოები და გამყოფები", "╔════════════╗\n  თქვენი ტექსტი\n╚════════════╝\n✦ ━━━━━━━━━━ ✦"]]},
  ru: {
    destination:'Назначение сообщения',main:'Основные',special:'Специальные',
    destinations:['Личный чат','Чат альянса','Чат нации','Групповой чат','Ответ на мировую публикацию','Стена альянса','Объявление при создании альянса','Чат битвы альянсов','Быстрый чат битвы альянсов','Всемирное уведомление'],
    visible:'Видимый текст',used:'Игровой код',left:'Осталось',budget:'Лимит в единицах UTF-16',
    limitsNote:'Личный чат и стена альянса проверены игроком. Для остальных назначений практическая проверка всех серверных ограничений не завершена.',unknownLimits:'Лимиты игровой почты и подарков пока не установлены.',
    split:'Разделить без потерь',splitTitle:'Части сообщения',splitHint:'Каждая часть содержит собственное оформление. Номера показаны отдельно и не копируются.',
    single:'Для этого назначения нужен один текст: сократи сообщение или оформление. Последовательная вставка частей в одиночное поле может заменить содержимое.',
    splitError:'Один символ или цельный блок с оформлением не помещается в лимит. Уменьши его оформление.',
    part:'Часть {n} из {total}',copyPart:'Копировать часть',more:'Показать ещё',
    symbols:'Символы и украшения',symbolCategories:['Недавние','Избранное','Боевые','Декоративные','Стрелки','Рамки и разделители','Эмодзи'],
    symbolNote:'Эти 50 элементов проверены группами в личном игровом чате. Их вид в игре и совместимость с другими каналами могут отличаться.',
    insert:'Вставить',favorite:'В избранное',unfavorite:'Убрать из избранного',emptyRecent:'Здесь появятся недавно вставленные символы.',emptyFavorite:'Добавляй символы в избранное кнопкой ☆.',
    ready:'Готовые шаблоны',simplify:'Упростить градиент',simplifyHint:'Упрощение уменьшит число оттенков. Предыдущий вариант останется в истории отмены.',simplified:'Градиент упрощён по запросу.',
    templates:[['Объявление альянса',null],['Набор игроков',null],['Боевой приказ','⚔ БОЕВОЙ ПРИКАЗ ⚔\nЦель: [укажи цель]\nСбор: [время сервера]\nДействуем по команде!'],['Правила альянса',null],['Подготовка к событию','★ ГОТОВИМСЯ К СОБЫТИЮ ★\nНачало: [время сервера]\nПодготовьте войска и ресурсы.\nПроверьте инструкции альянса.'],['Поздравление','✦ ПОЗДРАВЛЯЕМ! ✦\nОтличный результат и сильная команда!\nСпасибо каждому за вклад!'],['Декоративные заголовки','╔══ ✦ АЛЬЯНС ✦ ══╗\n★ Важное сообщение ★\n╚════════════╝'],['Рамки и разделители','╔════════════╗\n  Ваш текст\n╚════════════╝\n✦ ━━━━━━━━━━ ✦']]
  },
  pt: {
    "destination": "Destino da mensagem",
    "main": "Principais",
    "special": "Especiais",
    "destinations": [
      "Chat privado",
      "Chat da aliança",
      "Chat da nação",
      "Chat em grupo",
      "Resposta a uma publicação mundial",
      "Mural da aliança",
      "Anúncio de criação da aliança",
      "Chat da batalha de alianças",
      "Chat rápido da batalha de alianças",
      "Notificação mundial"
    ],
    "visible": "Texto visível",
    "used": "Código do jogo",
    "left": "Restante",
    "budget": "Limite em unidades UTF-16",
    "limitsNote": "O chat privado e o mural da aliança foram verificados por um jogador. Nem todos os limites dos demais destinos foram verificados na prática.",
    "unknownLimits": "Os limites do correio do jogo e dos presentes ainda não foram definidos.",
    "split": "Dividir sem perdas",
    "splitTitle": "Partes da mensagem",
    "splitHint": "Cada parte contém sua própria formatação. Os números das partes são exibidos separadamente e não são copiados.",
    "single": "Este destino exige um único texto: encurte a mensagem ou a formatação. Colar partes em um único campo pode substituir seu conteúdo.",
    "splitError": "Um caractere ou bloco indivisível formatado excede o limite. Reduza a formatação.",
    "part": "Parte {n} de {total}",
    "copyPart": "Copiar parte",
    "more": "Mostrar mais",
    "symbols": "Símbolos e decorações",
    "symbolCategories": [
      "Recentes",
      "Favoritos",
      "Combate",
      "Decorativos",
      "Setas",
      "Molduras e separadores",
      "Emojis"
    ],
    "symbolNote": "Estes 50 itens foram testados em grupos no chat privado do jogo. Sua aparência e compatibilidade com outros canais podem variar.",
    "insert": "Inserir",
    "favorite": "Adicionar aos favoritos",
    "unfavorite": "Remover dos favoritos",
    "emptyRecent": "Os símbolos inseridos recentemente aparecerão aqui.",
    "emptyFavorite": "Use ☆ para adicionar símbolos aos favoritos.",
    "ready": "Modelos editáveis",
    "simplify": "Simplificar gradiente",
    "simplifyHint": "A simplificação reduz a quantidade de tons. A versão anterior permanece no histórico de desfazer.",
    "simplified": "Gradiente simplificado a pedido.",
    "templates": [
      [
        "Anúncio da aliança",
        null
      ],
      [
        "Recrutamento de jogadores",
        null
      ],
      [
        "Ordem de batalha",
        "⚔ ORDEM DE BATALHA ⚔\nAlvo: [informe o alvo]\nReunião: [horário do servidor]\nAvancem sob comando!"
      ],
      [
        "Regras da aliança",
        null
      ],
      [
        "Preparação para evento",
        "★ PREPARAÇÃO PARA O EVENTO ★\nInício: [horário do servidor]\nPreparem tropas e recursos.\nConfiram as instruções da aliança."
      ],
      [
        "Parabéns",
        "✦ PARABÉNS! ✦\nÓtimo resultado e equipe forte!\nObrigado a todos pela contribuição!"
      ],
      [
        "Títulos decorativos",
        "╔══ ✦ ALIANÇA ✦ ══╗\n★ Mensagem importante ★\n╚════════════╝"
      ],
      [
        "Molduras e separadores",
        "╔════════════╗\n  Seu texto\n╚════════════╝\n✦ ━━━━━━━━━━ ✦"
      ]
    ]
  },
  en: {
    destination:'Message destination',main:'Main',special:'Special',
    destinations:['Private chat','Alliance chat','Nation chat','Group chat','Reply to a world post','Alliance wall','Alliance creation announcement','Alliance battle chat','Alliance battle quick chat','World notification'],
    visible:'Visible text',used:'Game code',left:'Remaining',budget:'Limit in UTF-16 units',
    limitsNote:'Private chat and the alliance wall were checked by a player. All server limits for the other destinations have not been verified in practice.',unknownLimits:'Game mail and gift limits are not established yet.',
    split:'Split without loss',splitTitle:'Message parts',splitHint:'Each part includes its own formatting. Part numbers are displayed separately and are not copied.',
    single:'This destination needs one text: shorten the message or formatting. Pasting parts into a single field may replace its contents.',splitError:'One character or indivisible formatted block exceeds the limit. Reduce its formatting.',
    part:'Part {n} of {total}',copyPart:'Copy part',more:'Show more',
    symbols:'Symbols and decorations',symbolCategories:['Recent','Favorites','Combat','Decorative','Arrows','Frames and dividers','Emoji'],
    symbolNote:'These 50 items were tested in groups in private game chat. Their appearance and compatibility with other channels may differ.',
    insert:'Insert',favorite:'Add to favorites',unfavorite:'Remove from favorites',emptyRecent:'Recently inserted symbols will appear here.',emptyFavorite:'Use ☆ to add symbols to favorites.',
    ready:'Ready-to-edit templates',simplify:'Simplify gradient',simplifyHint:'Simplification reduces the number of shades. The previous version stays in undo history.',simplified:'Gradient simplified on request.',
    templates:[['Alliance announcement',null],['Player recruitment',null],['Battle order','⚔ BATTLE ORDER ⚔\nTarget: [enter target]\nRally: [server time]\nMove on command!'],['Alliance rules',null],['Event preparation','★ EVENT PREPARATION ★\nStart: [server time]\nPrepare troops and resources.\nCheck alliance instructions.'],['Congratulations','✦ CONGRATULATIONS! ✦\nGreat result and a strong team!\nThank you all for your contribution!'],['Decorative headings','╔══ ✦ ALLIANCE ✦ ══╗\n★ Important message ★\n╚════════════╝'],['Frames and dividers','╔════════════╗\n  Your text\n╚════════════╝\n✦ ━━━━━━━━━━ ✦']]
  },
  es: {
    destination:'Destino del mensaje',main:'Principales',special:'Especiales',
    destinations:['Chat privado','Chat de la alianza','Chat de la nación','Chat de grupo','Respuesta a una publicación mundial','Muro de la alianza','Anuncio al crear alianza','Chat de batalla de alianzas','Chat rápido de batalla de alianzas','Notificación mundial'],
    visible:'Texto visible',used:'Código del juego',left:'Disponible',budget:'Límite en unidades UTF-16',
    limitsNote:'Un jugador comprobó el chat privado y el muro de la alianza. No se han verificado en la práctica todos los límites del servidor para los demás destinos.',unknownLimits:'Los límites del correo del juego y los regalos aún no están establecidos.',
    split:'Dividir sin pérdidas',splitTitle:'Partes del mensaje',splitHint:'Cada parte lleva su propio formato. Los números se muestran aparte y no se copian.',
    single:'Este destino requiere un solo texto: acorta el mensaje o su formato. Pegar partes en un campo único puede sustituir su contenido.',splitError:'Un carácter o bloque indivisible con formato supera el límite. Reduce su formato.',
    part:'Parte {n} de {total}',copyPart:'Copiar parte',more:'Mostrar más',
    symbols:'Símbolos y adornos',symbolCategories:['Recientes','Favoritos','Combate','Decorativos','Flechas','Marcos y separadores','Emojis'],
    symbolNote:'Estos 50 elementos se probaron por grupos en el chat privado del juego. Su aspecto y compatibilidad con otros canales pueden variar.',
    insert:'Insertar',favorite:'Añadir a favoritos',unfavorite:'Quitar de favoritos',emptyRecent:'Aquí aparecerán los símbolos insertados recientemente.',emptyFavorite:'Usa ☆ para añadir símbolos a favoritos.',
    ready:'Plantillas editables',simplify:'Simplificar degradado',simplifyHint:'La simplificación reduce la cantidad de tonos. La versión anterior permanece en el historial de deshacer.',simplified:'Degradado simplificado a petición.',
    templates:[['Anuncio de alianza',null],['Reclutamiento',null],['Orden de batalla','⚔ ORDEN DE BATALLA ⚔\nObjetivo: [indica objetivo]\nReunión: [hora del servidor]\n¡Actuad a la orden!'],['Reglas de alianza',null],['Preparar un evento','★ PREPARACIÓN DEL EVENTO ★\nInicio: [hora del servidor]\nPreparad tropas y recursos.\nRevisad las instrucciones de la alianza.'],['Felicitación','✦ ¡FELICIDADES! ✦\n¡Gran resultado y gran equipo!\n¡Gracias por vuestra aportación!'],['Títulos decorativos','╔══ ✦ ALIANZA ✦ ══╗\n★ Mensaje importante ★\n╚════════════╝'],['Marcos y separadores','╔════════════╗\n  Tu texto\n╚════════════╝\n✦ ━━━━━━━━━━ ✦']]
  },
  vi: {
    destination:'Nơi gửi tin nhắn',main:'Chính',special:'Đặc biệt',
    destinations:['Trò chuyện riêng','Trò chuyện liên minh','Trò chuyện quốc gia','Trò chuyện nhóm','Trả lời bài đăng thế giới','Tường liên minh','Thông báo khi lập liên minh','Trò chuyện trận liên minh','Trò chuyện nhanh trận liên minh','Thông báo thế giới'],
    visible:'Văn bản hiển thị',used:'Mã trò chơi',left:'Còn lại',budget:'Giới hạn theo đơn vị UTF-16',
    limitsNote:'Người chơi đã kiểm tra trò chuyện riêng và tường liên minh. Chưa kiểm chứng thực tế mọi giới hạn máy chủ của các nơi gửi khác.',unknownLimits:'Chưa xác định giới hạn thư trong trò chơi và quà tặng.',
    split:'Chia mà không mất nội dung',splitTitle:'Các phần tin nhắn',splitHint:'Mỗi phần có định dạng riêng. Số thứ tự hiển thị bên ngoài và không được sao chép.',
    single:'Nơi này cần một đoạn văn bản: hãy rút gọn nội dung hoặc định dạng. Dán nhiều phần vào một ô có thể thay nội dung cũ.',splitError:'Một ký tự hoặc khối định dạng không thể tách vượt giới hạn. Hãy giảm định dạng.',
    part:'Phần {n}/{total}',copyPart:'Sao chép phần',more:'Hiện thêm',
    symbols:'Ký hiệu và trang trí',symbolCategories:['Gần đây','Yêu thích','Chiến đấu','Trang trí','Mũi tên','Khung và đường ngăn','Biểu tượng cảm xúc'],
    symbolNote:'50 mục này được thử theo nhóm trong trò chuyện riêng của trò chơi. Hình thức và khả năng dùng ở kênh khác có thể khác.',
    insert:'Chèn',favorite:'Thêm yêu thích',unfavorite:'Bỏ yêu thích',emptyRecent:'Ký hiệu vừa chèn sẽ xuất hiện ở đây.',emptyFavorite:'Dùng ☆ để thêm ký hiệu yêu thích.',
    ready:'Mẫu có thể chỉnh sửa',simplify:'Đơn giản hóa chuyển màu',simplifyHint:'Đơn giản hóa sẽ giảm số sắc màu. Bản trước vẫn nằm trong lịch sử hoàn tác.',simplified:'Đã đơn giản hóa chuyển màu theo yêu cầu.',
    templates:[['Thông báo liên minh',null],['Tuyển thành viên',null],['Mệnh lệnh chiến đấu','⚔ MỆNH LỆNH CHIẾN ĐẤU ⚔\nMục tiêu: [nhập mục tiêu]\nTập kết: [giờ máy chủ]\nHành động theo lệnh!'],['Quy tắc liên minh',null],['Chuẩn bị sự kiện','★ CHUẨN BỊ SỰ KIỆN ★\nBắt đầu: [giờ máy chủ]\nChuẩn bị quân và tài nguyên.\nXem hướng dẫn của liên minh.'],['Chúc mừng','✦ CHÚC MỪNG! ✦\nKết quả tuyệt vời, đội ngũ mạnh mẽ!\nCảm ơn đóng góp của mọi người!'],['Tiêu đề trang trí','╔══ ✦ LIÊN MINH ✦ ══╗\n★ Tin nhắn quan trọng ★\n╚════════════╝'],['Khung và đường ngăn','╔════════════╗\n  Văn bản của bạn\n╚════════════╝\n✦ ━━━━━━━━━━ ✦']]
  },
  ar: {
    destination:'وجهة الرسالة',main:'الرئيسية',special:'الخاصة',
    destinations:['محادثة خاصة','محادثة التحالف','محادثة الأمة','محادثة جماعية','الرد على منشور عالمي','جدار التحالف','إعلان إنشاء التحالف','محادثة معركة التحالفات','المحادثة السريعة لمعركة التحالفات','إشعار عالمي'],
    visible:'النص الظاهر',used:'رمز اللعبة',left:'المتبقي',budget:'الحد بوحدات UTF-16',
    limitsNote:'اختبر لاعب المحادثة الخاصة وجدار التحالف. لم تُختبر عمليًا جميع حدود الخادم للوجهات الأخرى.',unknownLimits:'لم تُحدد بعد حدود بريد اللعبة والهدايا.',
    split:'تقسيم دون فقدان',splitTitle:'أجزاء الرسالة',splitHint:'لكل جزء تنسيقه الخاص. تظهر أرقام الأجزاء منفصلة ولا تُنسخ.',
    single:'تحتاج هذه الوجهة إلى نص واحد: اختصر الرسالة أو التنسيق. قد يؤدي لصق الأجزاء في حقل واحد إلى استبدال محتواه.',splitError:'يتجاوز حرف أو مقطع منسق غير قابل للتقسيم الحد. قلل تنسيقه.',
    part:'الجزء {n} من {total}',copyPart:'نسخ الجزء',more:'إظهار المزيد',
    symbols:'الرموز والزخارف',symbolCategories:['الأخيرة','المفضلة','القتال','الزخرفة','الأسهم','الإطارات والفواصل','الرموز التعبيرية'],
    symbolNote:'اختُبرت هذه العناصر الخمسون في مجموعات داخل المحادثة الخاصة باللعبة. قد يختلف مظهرها وتوافقها مع القنوات الأخرى.',
    insert:'إدراج',favorite:'إضافة للمفضلة',unfavorite:'إزالة من المفضلة',emptyRecent:'ستظهر هنا الرموز المُدرجة مؤخرًا.',emptyFavorite:'استخدم ☆ لإضافة الرموز إلى المفضلة.',
    ready:'قوالب جاهزة للتعديل',simplify:'تبسيط التدرج',simplifyHint:'يقلل التبسيط عدد درجات اللون. تبقى النسخة السابقة في سجل التراجع.',simplified:'تم تبسيط التدرج عند الطلب.',
    templates:[['إعلان التحالف',null],['تجنيد اللاعبين',null],['أمر قتالي','⚔ أمر قتالي ⚔\nالهدف: [أدخل الهدف]\nالتجمع: [وقت الخادم]\nالتحرك عند صدور الأمر!'],['قواعد التحالف',null],['الاستعداد للحدث','★ الاستعداد للحدث ★\nالبداية: [وقت الخادم]\nجهزوا القوات والموارد.\nراجعوا تعليمات التحالف.'],['تهنئة','✦ تهانينا! ✦\nنتيجة رائعة وفريق قوي!\nشكرًا لمساهمة الجميع!'],['عناوين مزخرفة','╔══ ✦ التحالف ✦ ══╗\n★ رسالة مهمة ★\n╚════════════╝'],['إطارات وفواصل','╔════════════╗\n  نصك هنا\n╚════════════╝\n✦ ━━━━━━━━━━ ✦']]
  },
  zh: {
    destination:'訊息用途',main:'常用',special:'特殊',
    destinations:['私人聊天','聯盟聊天','國家聊天','群組聊天','回覆世界貼文','聯盟留言牆','建立聯盟公告','聯盟戰聊天','聯盟戰快捷聊天','世界通知'],
    visible:'可見文字',used:'遊戲代碼',left:'剩餘',budget:'以UTF-16單位計算的上限',
    limitsNote:'私人聊天與聯盟留言牆已由玩家實測，其他用途的全部伺服器限制尚未完成實測。',unknownLimits:'遊戲郵件與禮物的上限尚未確定。',
    split:'完整分段',splitTitle:'訊息分段',splitHint:'每段都有獨立格式。段號顯示在外，不會複製到內容中。',
    single:'此用途需要單段文字，請縮短文字或格式。在單一欄位連續貼上可能會覆蓋原內容。',splitError:'一個字元或不可分割的格式區塊已超出上限，請減少其格式。',
    part:'第{n}段，共{total}段',copyPart:'複製此段',more:'顯示更多',
    symbols:'符號與裝飾',symbolCategories:['最近使用','收藏','戰鬥','裝飾','箭頭','邊框與分隔線','表情符號'],
    symbolNote:'這50個項目已分組於遊戲私人聊天測試，遊戲內外的顯示方式及其他頻道相容性可能不同。',
    insert:'插入',favorite:'加入收藏',unfavorite:'移除收藏',emptyRecent:'最近插入的符號將顯示於此。',emptyFavorite:'使用☆將符號加入收藏。',
    ready:'可編輯範本',simplify:'簡化漸層',simplifyHint:'簡化會減少色階，原版本保留於復原紀錄中。',simplified:'已依要求簡化漸層。',
    templates:[['聯盟公告',null],['招募玩家',null],['戰鬥命令','⚔ 戰鬥命令 ⚔\n目標：[填寫目標]\n集合：[伺服器時間]\n等待指令後行動！'],['聯盟規則',null],['活動準備','★ 活動準備 ★\n開始：[伺服器時間]\n準備部隊與資源。\n請查看聯盟指示。'],['祝賀','✦ 恭喜！ ✦\n精彩的成果，強大的團隊！\n感謝每位成員的付出！'],['裝飾標題','╔══ ✦ 聯盟 ✦ ══╗\n★ 重要訊息 ★\n╚════════════╝'],['邊框與分隔線','╔════════════╗\n  你的文字\n╚════════════╝\n✦ ━━━━━━━━━━ ✦']]
  },
  hr: {
    destination:'Namjena poruke',main:'Osnovno',special:'Posebno',
    destinations:['Privatni razgovor','Razgovor saveza','Razgovor nacije','Grupni razgovor','Odgovor na svjetsku objavu','Zid saveza','Objava pri stvaranju saveza','Razgovor bitke saveza','Brzi razgovor bitke saveza','Svjetska obavijest'],
    visible:'Vidljivi tekst',used:'Kod igre',left:'Preostalo',budget:'Ograničenje u jedinicama UTF-16',
    limitsNote:'Igrač je provjerio privatni razgovor i zid saveza. Nisu praktično provjerena sva poslužiteljska ograničenja drugih namjena.',unknownLimits:'Ograničenja pošte u igri i darova još nisu utvrđena.',
    split:'Podijeli bez gubitka',splitTitle:'Dijelovi poruke',splitHint:'Svaki dio sadrži vlastito oblikovanje. Brojevi su izvan teksta i ne kopiraju se.',
    single:'Za ovu namjenu potreban je jedan tekst: skrati poruku ili oblikovanje. Lijepljenje dijelova u jedno polje može zamijeniti sadržaj.',splitError:'Jedan znak ili nedjeljiv oblikovani blok prelazi ograničenje. Smanji njegovo oblikovanje.',
    part:'Dio {n} od {total}',copyPart:'Kopiraj dio',more:'Prikaži više',
    symbols:'Simboli i ukrasi',symbolCategories:['Nedavno','Omiljeno','Borbeni','Ukrasni','Strelice','Okviri i razdjelnici','Emotikoni'],
    symbolNote:'Ovih 50 elemenata ispitano je u skupinama u privatnom razgovoru igre. Prikaz i kompatibilnost s drugim kanalima mogu se razlikovati.',
    insert:'Umetni',favorite:'Dodaj u omiljeno',unfavorite:'Ukloni iz omiljenog',emptyRecent:'Ovdje će se pojaviti nedavno umetnuti simboli.',emptyFavorite:'Koristi ☆ za dodavanje simbola u omiljeno.',
    ready:'Predlošci za uređivanje',simplify:'Pojednostavni gradijent',simplifyHint:'Pojednostavljenje smanjuje broj nijansi. Prethodna verzija ostaje u povijesti poništavanja.',simplified:'Gradijent pojednostavljen na zahtjev.',
    templates:[['Objava saveza',null],['Regrutacija igrača',null],['Borbena zapovijed','⚔ BORBENA ZAPOVIJED ⚔\nCilj: [upiši cilj]\nOkupljanje: [vrijeme poslužitelja]\nKrećemo na zapovijed!'],['Pravila saveza',null],['Priprema za događaj','★ PRIPREMA ZA DOGAĐAJ ★\nPočetak: [vrijeme poslužitelja]\nPripremite vojsku i resurse.\nProvjerite upute saveza.'],['Čestitka','✦ ČESTITAMO! ✦\nOdličan rezultat i snažan tim!\nHvala svima na doprinosu!'],['Ukrasni naslovi','╔══ ✦ SAVEZ ✦ ══╗\n★ Važna poruka ★\n╚════════════╝'],['Okviri i razdjelnici','╔════════════╗\n  Tvoj tekst\n╚════════════╝\n✦ ━━━━━━━━━━ ✦']]
  },
  it: {
    destination:'Destinazione del messaggio',main:'Principali',special:'Speciali',
    destinations:['Chat privata','Chat alleanza','Chat nazione','Chat di gruppo','Risposta a un post mondiale','Bacheca alleanza','Annuncio alla creazione alleanza','Chat battaglia alleanze','Chat rapida battaglia alleanze','Notifica mondiale'],
    visible:'Testo visibile',used:'Codice di gioco',left:'Rimanenti',budget:'Limite in unità UTF-16',
    limitsNote:'Un giocatore ha verificato la chat privata e la bacheca alleanza. Non sono stati verificati nella pratica tutti i limiti del server per le altre destinazioni.',unknownLimits:'I limiti di posta del gioco e regali non sono ancora stabiliti.',
    split:'Dividi senza perdite',splitTitle:'Parti del messaggio',splitHint:'Ogni parte include la propria formattazione. I numeri sono mostrati separatamente e non vengono copiati.',
    single:'Questa destinazione richiede un solo testo: accorcia il messaggio o la formattazione. Incollare parti in un campo singolo può sostituirne il contenuto.',splitError:'Un carattere o blocco formattato indivisibile supera il limite. Riducine la formattazione.',
    part:'Parte {n} di {total}',copyPart:'Copia parte',more:'Mostra altro',
    symbols:'Simboli e decorazioni',symbolCategories:['Recenti','Preferiti','Combattimento','Decorativi','Frecce','Cornici e separatori','Emoji'],
    symbolNote:'Questi 50 elementi sono stati provati in gruppi nella chat privata del gioco. Aspetto e compatibilità con altri canali possono variare.',
    insert:'Inserisci',favorite:'Aggiungi ai preferiti',unfavorite:'Rimuovi dai preferiti',emptyRecent:'Qui appariranno i simboli inseriti di recente.',emptyFavorite:'Usa ☆ per aggiungere simboli ai preferiti.',
    ready:'Modelli modificabili',simplify:'Semplifica gradiente',simplifyHint:'La semplificazione riduce il numero di sfumature. La versione precedente resta nella cronologia di annullamento.',simplified:'Gradiente semplificato su richiesta.',
    templates:[['Annuncio alleanza',null],['Reclutamento giocatori',null],['Ordine di battaglia','⚔ ORDINE DI BATTAGLIA ⚔\nObiettivo: [inserisci obiettivo]\nRaduno: [ora del server]\nMuovetevi al comando!'],['Regole alleanza',null],['Preparazione evento','★ PREPARAZIONE EVENTO ★\nInizio: [ora del server]\nPreparate truppe e risorse.\nControllate le istruzioni alleanza.'],['Congratulazioni','✦ CONGRATULAZIONI! ✦\nGrande risultato e squadra forte!\nGrazie a tutti per il contributo!'],['Titoli decorativi','╔══ ✦ ALLEANZA ✦ ══╗\n★ Messaggio importante ★\n╚════════════╝'],['Cornici e separatori','╔════════════╗\n  Il tuo testo\n╚════════════╝\n✦ ━━━━━━━━━━ ✦']]
  },
  // Authored copy alone does not expose this locale in the Hub.
  'zh-hans': {
    "destination": "消息发送位置",
    "main": "常用",
    "special": "特殊",
    "destinations": [
      "私聊",
      "联盟聊天",
      "国家聊天",
      "群聊",
      "回复世界帖子",
      "联盟留言板",
      "创建联盟公告",
      "联盟战聊天",
      "联盟战快捷聊天",
      "世界通知"
    ],
    "visible": "显示文本",
    "used": "游戏格式代码",
    "left": "剩余",
    "budget": "上限（按 UTF-16 代码单元计）",
    "limitsNote": "有玩家验证了私聊和联盟留言板的限制。其他发送位置的全部服务器限制仍未经过实际验证。",
    "unknownLimits": "游戏邮件和礼物的限制尚未确认。",
    "split": "无损拆分",
    "splitTitle": "消息分段",
    "splitHint": "每一段都包含自己的格式。段落编号单独显示，不会复制。",
    "single": "此发送位置只接受一条文本。请缩短内容或简化格式。将多个分段粘贴到同一个输入框时，原有内容可能会被替换。",
    "splitError": "单个字符或无法拆分的格式块超出限制。请简化其格式。",
    "part": "第 {n} 段，共 {total} 段",
    "copyPart": "复制本段",
    "more": "显示更多",
    "symbols": "符号和装饰",
    "symbolCategories": [
      "最近使用",
      "收藏",
      "战斗",
      "装饰",
      "箭头",
      "边框和分隔线",
      "表情符号"
    ],
    "symbolNote": "这 50 个符号已分组在游戏私聊中测试。在其他频道中，显示效果和兼容性可能不同。",
    "insert": "插入",
    "favorite": "添加到收藏",
    "unfavorite": "取消收藏",
    "emptyRecent": "最近插入的符号会显示在这里。",
    "emptyFavorite": "点击 ☆ 收藏符号。",
    "ready": "可编辑模板",
    "simplify": "简化渐变",
    "simplifyHint": "简化会减少色阶。上一个版本仍可通过撤销恢复。",
    "simplified": "已按请求简化渐变。",
    "templates": [
      [
        "联盟公告",
        null
      ],
      [
        "招募玩家",
        null
      ],
      [
        "作战指令",
        "⚔ 作战指令 ⚔\n目标：[输入目标]\n集结：[服务器时间]\n按指令行动！"
      ],
      [
        "联盟规则",
        null
      ],
      [
        "活动准备",
        "★ 活动准备 ★\n开始时间：[服务器时间]\n请准备部队和资源。\n查看联盟指示。"
      ],
      [
        "祝贺",
        "✦ 恭喜！ ✦\n成绩出色，团队给力！\n感谢大家的付出！"
      ],
      [
        "装饰标题",
        "╔══ ✦ 联盟 ✦ ══╗\n★ 重要消息 ★\n╚════════════╝"
      ],
      [
        "边框和分隔线",
        "╔════════════╗\n  在此输入内容\n╚════════════╝\n✦ ━━━━━━━━━━ ✦"
      ]
    ]
  }
};
