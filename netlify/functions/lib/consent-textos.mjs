/* ═══ NO SE EDITA A MANO ═══
   Copia exacta de los textos y las firmas del portal (nuevo.html).
   La hace herramientas/saca-textos.py y la prueba 15 revisa que sigan
   iguales. */
export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

export const CONSENT_TEMPLATES = [
  { clave:'endodoncia',      titulo:'Consentimiento Informado para Tratamiento de Endodoncia', desc:'Endodoncia o retratamiento endodóntico', activo:true },
  { clave:'resina',          titulo:'Consentimiento Informado para Restauración con Resina',   desc:'Restauración directa con resina compuesta', activo:true },
  { clave:'zirconia',        titulo:'Consentimiento Informado para Corona de Zirconia',        desc:'Rehabilitación protésica con corona de zirconia', activo:true },
  { clave:'extraccion',      titulo:'Consentimiento Informado para Extracción Dental',         desc:'Exodoncia simple o quirúrgica', activo:true },
  { clave:'limpieza',        titulo:'Consentimiento Informado para Limpieza Dental',           desc:'Profilaxis con ultrasonido', activo:true },
  { clave:'blanq_profilaxis',titulo:'Consentimiento Informado para Blanqueamiento con Profilaxis', desc:'Blanqueamiento + limpieza simple (sin ultrasonido)', activo:true },
  { clave:'blanq_limpieza',  titulo:'Consentimiento Informado para Blanqueamiento con Limpieza',   desc:'Blanqueamiento + limpieza con ultrasonido', activo:true },
  { clave:'implante', titulo:'Consentimiento Informado para Colocación de Implante Dental', desc:'Cirugía de implante', activo:true },
  { clave:'carilla', titulo:'Consentimiento Informado para Carillas Dentales', desc:'Carillas de cerámica o resina', activo:true },
  { clave:'incrustacion', titulo:'Consentimiento Informado para Incrustación Dental', desc:'Incrustación (inlay, onlay u overlay)', activo:true },
  { clave:'injerto', titulo:'Consentimiento Informado para Injerto Óseo o de Encía', desc:'Injerto de hueso o de tejido blando', activo:true },
  { clave:'periodoncia', titulo:'Consentimiento Informado para Tratamiento Periodontal', desc:'Raspado y alisado radicular (limpieza profunda)', activo:true },
  { clave:'ortodoncia', titulo:'Consentimiento Informado para Tratamiento de Ortodoncia', desc:'Inicio de ortodoncia con brackets', activo:true },
];

export const CONSENT_BODIES = {
  // ===== ENDODONCIA =====
  endodoncia: (d)=>`
  <p>Yo, <b>${esc(d.pacienteNombre||'__________')}</b>, con fecha de nacimiento <b>${d.fechaNac||'____________'}</b>, he sido informado(a) por la <b>Dra. Itzel Montserrat Gallegos Mares</b> (Céd. Prof. 13619032) y otorgo mi consentimiento para la realización de un <b>tratamiento de endodoncia o retratamiento endodóntico</b> en el/los órgano(s) dentario(s) ${d.diente?('<b>'+esc(d.diente)+'</b>'):'(por definir)'}, en los términos siguientes.</p>
<h4>1. Descripción del procedimiento</h4>
<p>Consiste en retirar el <b>tejido del nervio</b> (pulpa) dañado, infectado o necrótico del interior del diente, para limpiar, desinfectar y sellar los conductos, conservando la pieza. El <b>retratamiento</b> se realiza cuando un diente ya tratado presenta síntomas, infección o falla del sellado previo.</p>
<h4>2. Beneficios esperados</h4>
<p>Conservar la pieza natural, eliminar el dolor o la infección y mantener la función masticatoria, evitando la extracción.</p>
<h4>3. Riesgos y posibles complicaciones</h4>
<ul><li>Dolor o inflamación postoperatoria.</li><li>Fractura de instrumental dentro del conducto.</li><li>Perforación de la raíz o pared del diente.</li><li>Persistencia de infección o absceso.</li><li>Cambio de color del diente tratado.</li><li>Reabsorción radicular o daño periodontal.</li><li>Necesidad de varias citas.</li><li>Posibilidad de que el diente resulte <b>no restaurable</b> y deba extraerse.</li><li>Necesidad de repetir el tratamiento, cirugía endodóntica o extracción.</li><li>En casos poco frecuentes, reacción a medicamentos o materiales.</li></ul>
<h4>4. Alternativas</h4>
<p>Extracción de la pieza con posterior rehabilitación (puente, prótesis o implante); o no realizar el tratamiento, con riesgo de progresión de la infección y pérdida dental.</p>
<h4>5. Limitaciones y reconstrucción</h4>
<p>El éxito no está garantizado al 100% (la literatura reporta 86-98% en tratamiento primario y 70-85% en retratamiento). El diente queda <b>frágil</b> y requiere una <b>reconstrucción posterior</b> (poste/muñón, resina, incrustación o corona); no retrasar la restauración definitiva para evitar su fractura.</p>

  <h4>Revisión postoperatoria y seguimiento</h4>
  <div class="box">Toda consulta de revisión o seguimiento posterior al tratamiento tiene un costo de <b>$200 MXN</b> (menor al de una consulta inicial). Esta revisión es un control clínico para detectar y atender oportunamente cualquier eventualidad, y no representa garantía de un resultado determinado.</div>
  
  <div class="acept"><b>Aceptación.</b> Manifiesto que la información me fue explicada en lenguaje comprensible, que se resolvieron mis dudas y que comprendo los alcances, riesgos, beneficios y limitaciones del procedimiento. <b>Autorizo</b> su realización, <b>así como la atención de las contingencias y urgencias</b> que pudieran derivarse, conforme al principio de libertad prescriptiva del personal de salud.</div>
  <div class="box"><b>Revocación.</b> Podré revocar este consentimiento en cualquier momento previo al inicio del procedimiento, sin que ello afecte la atención que requiera. Tratándose de paciente <b>menor de edad</b> o incapaz, el documento será suscrito por el padre, madre, tutor o representante legal.</div>
  <div class="postop"><div class="postop-h">Indicaciones Postoperatorias</div><div class="postop-t">Cuidados después de una Endodoncia</div><ul><li>Evite masticar del lado tratado hasta que coloque la <b>restauración definitiva</b>; el diente queda frágil y puede fracturarse.</li><li>Es normal cierta <b>sensibilidad o molestia al masticar</b> los primeros 3-7 días; tome el analgésico indicado.</li><li>Mantenga buena higiene: cepillado suave e hilo dental; enjuague con agua tibia con sal si se le indica.</li><li>Si recibió anestesia, evite alimentos calientes y duros hasta recuperar la sensibilidad.</li><li>Evite alimentos muy duros, pegajosos o crujientes los primeros días.</li><li>No fume ni consuma alcohol al menos 48 horas.</li><li><b>Técnica de higiene:</b> cepille al menos dos veces al día con técnica adecuada, use <b>hilo dental</b> a diario y, de ser posible, <b>irrigador bucal</b> para limpiar entre los dientes y alrededor de la restauración. Una buena higiene es indispensable para la duración del tratamiento.</li><li>Comuníquese si presenta dolor intenso que no cede, inflamación de cara o cuello, fiebre, o si la restauración temporal se desprende. <b>Tel. 663 118 0376.</b></li></ul></div>
  <div class="box" style="margin-top:14px"><b>Constancia de indicaciones:</b> confirmo que se me entregaron y explicaron las indicaciones postoperatorias, las comprendí y me comprometo a seguirlas.</div>
  `,
  // ===== RESINA =====
  resina: (d)=>`
  <p>Yo, <b>${esc(d.pacienteNombre||'__________')}</b>, con fecha de nacimiento <b>${d.fechaNac||'____________'}</b>, he sido informado(a) por la <b>Dra. Itzel Montserrat Gallegos Mares</b> (Céd. Prof. 13619032) y otorgo mi consentimiento para la realización de una <b>restauración con resina</b> en el/los órgano(s) dentario(s) ${d.diente?('<b>'+esc(d.diente)+'</b>'):'(por definir)'}, en los términos siguientes.</p>
<h4>1. Descripción del procedimiento</h4>
<p>Se elimina el tejido dañado o cariado del diente y se repone con <b>resina compuesta</b> del color del diente, que se adhiere con un sistema adhesivo y se endurece con luz, restaurando su forma, función y estética en una sola cita.</p>
<h4>2. Beneficios esperados</h4>
<p>Conservar la mayor cantidad de estructura dental sana, detener el avance de la caries, restaurar la función masticatoria y mejorar la estética con un material del color del diente.</p>
<h4>3. Riesgos y posibles complicaciones</h4>
<ul><li><b>Hipersensibilidad postoperatoria</b> al frío, calor o presión, generalmente transitoria.</li><li>Necesidad de ajuste de la mordida en una cita posterior.</li><li>Con el tiempo: filtración marginal, desadaptación, pigmentación o desprendimiento de la resina.</li><li>Fractura de la restauración o del diente ante fuerzas excesivas o bruxismo.</li><li>Caries recurrente en caso de higiene deficiente.</li><li>En caries profundas, posible inflamación del nervio (pulpitis) que requiera <b>tratamiento de conductos (endodoncia)</b> o, en casos extremos, la extracción de la pieza.</li><li>En casos poco frecuentes, reacción a los materiales.</li></ul>
<h4>4. Alternativas</h4>
<p>Incrustación, corona u otra restauración indirecta; o no realizar el tratamiento, con riesgo de avance de la caries, dolor, infección y posible pérdida del diente.</p>
<h4>5. Limitaciones</h4>
<p>La duración de la resina depende del tamaño de la restauración, la higiene, los hábitos (bruxismo, morder objetos duros) y el seguimiento. No se garantiza una duración indefinida del material. En pacientes con <b>bruxismo</b>, el uso de una <b>guarda nocturna</b> es necesario para prevenir el desgaste prematuro de las resinas.</p>
  <div class="garantia"><b>Garantía.</b> Esta restauración cuenta con garantía de <b>2 semanas</b> contra desprendimiento o fractura del material: se corrige sin costo.
<br><b>La garantía no aplica</b> ante traumatismos, fractura por morder objetos duros, bruxismo sin guarda, higiene deficiente o incumplimiento de indicaciones y citas de control.</div>

  <h4>Revisión postoperatoria y seguimiento</h4>
  <div class="box">Toda consulta de revisión o seguimiento posterior al tratamiento tiene un costo de <b>$200 MXN</b> (menor al de una consulta inicial). Esta revisión es un control clínico para detectar y atender oportunamente cualquier eventualidad, y no representa garantía de un resultado determinado.</div>
  
  <div class="acept"><b>Aceptación.</b> Manifiesto que la información me fue explicada en lenguaje comprensible, que se resolvieron mis dudas y que comprendo los alcances, riesgos, beneficios y limitaciones del procedimiento. <b>Autorizo</b> su realización, <b>así como la atención de las contingencias y urgencias</b> que pudieran derivarse, conforme al principio de libertad prescriptiva del personal de salud.</div>
  <div class="box"><b>Revocación.</b> Podré revocar este consentimiento en cualquier momento previo al inicio del procedimiento, sin que ello afecte la atención que requiera. Tratándose de paciente <b>menor de edad</b> o incapaz, el documento será suscrito por el padre, madre, tutor o representante legal.</div>
  <div class="postop"><div class="postop-h">Indicaciones Postoperatorias</div><div class="postop-t">Cuidados después de una Restauración con Resina</div><ul><li>Si recibió anestesia, evite masticar y alimentos calientes hasta recuperar la sensibilidad, para no morderse labio, mejilla o lengua.</li><li>Es normal cierta <b>sensibilidad</b> al frío, calor o presión los primeros días; suele disminuir gradualmente.</li><li>Las primeras <b>24-48 horas</b> evite alimentos y bebidas con colorantes fuertes (café, té, vino, refrescos oscuros) y tabaco, ya que la resina puede pigmentarse.</li><li>Evite morder alimentos muy duros o pegajosos, hielo y objetos (uñas, plumas) sobre el diente tratado.</li><li>Mantenga buena higiene: cepillado e hilo dental.</li><li>Si siente la <b>mordida alta</b> o desnivelada al cerrar, comuníquese para un ajuste; no espere a que moleste.</li><li><b>Guarda nocturna:</b> si usted presenta <b>bruxismo</b> (apretar o rechinar los dientes), es necesario realizarse una <b>guarda nocturna</b> para evitar el desgaste anticipado o la fractura de la resina. Su uso es indispensable para la duración de la restauración.</li><li><b>Técnica de higiene:</b> cepille al menos dos veces al día con técnica adecuada, use <b>hilo dental</b> a diario y, de ser posible, <b>irrigador bucal</b> para limpiar entre los dientes y alrededor de la restauración. Una buena higiene es indispensable para la duración del tratamiento.</li><li>Comuníquese si presenta dolor intenso que no cede, inflamación, o si la restauración se fractura o desprende. <b>Tel. 663 118 0376.</b></li></ul></div>
  <div class="box" style="margin-top:14px"><b>Constancia de indicaciones:</b> confirmo que se me entregaron y explicaron las indicaciones postoperatorias, las comprendí y me comprometo a seguirlas.</div>
  `,
  // ===== ZIRCONIA =====
  zirconia: (d)=>`
  <p>Yo, <b>${esc(d.pacienteNombre||'__________')}</b>, con fecha de nacimiento <b>${d.fechaNac||'____________'}</b>, he sido informado(a) por la <b>Dra. Itzel Montserrat Gallegos Mares</b> (Céd. Prof. 13619032) y otorgo mi consentimiento para la realización de la colocación de una <b>corona de zirconia</b> en el/los órgano(s) dentario(s) ${d.diente?('<b>'+esc(d.diente)+'</b>'):'(por definir)'}, en los términos siguientes.</p>
<h4>1. Descripción del procedimiento</h4>
<p>Se da forma al diente (<b>preparación</b>), se toma una impresión o escaneo y se coloca una <b>corona provisional</b>; en una cita posterior se cementa la <b>corona de zirconia</b> elaborada a la medida, que restaura forma, función y estética.</p>
<h4>2. Beneficios esperados</h4>
<p>Restaurar un diente muy destruido o tratado de conductos, con un material resistente y de aspecto natural, devolviendo función y estética.</p>
<h4>3. Riesgos y posibles complicaciones</h4>
<ul><li>Sensibilidad temporal tras la preparación, sobre todo al frío.</li><li>Posible <b>pulpitis</b> que requiera tratamiento de conductos antes o después de la corona.</li><li>Molestia o desprendimiento temporal de la corona provisional.</li><li>Necesidad de ajustes de la mordida.</li><li>Fractura o descementado de la corona ante fuerzas excesivas o bruxismo.</li><li>Inflamación de la encía alrededor de la corona si la higiene es deficiente.</li><li>Ligera variación de color respecto a los dientes vecinos.</li></ul>
<h4>4. Alternativas</h4>
<p>Corona de otro material (porcelana, metal-porcelana), incrustación, o extracción y reposición; o no realizar el tratamiento, con riesgo de fractura o pérdida del diente.</p>
<h4>5. Limitaciones</h4>
<p>La duración de la corona depende de la higiene, los hábitos (bruxismo), la mordida y las citas de control.</p>

  <h4>Revisión postoperatoria y seguimiento</h4>
  <div class="box">Toda consulta de revisión o seguimiento posterior al tratamiento tiene un costo de <b>$200 MXN</b> (menor al de una consulta inicial). Esta revisión es un control clínico para detectar y atender oportunamente cualquier eventualidad, y no representa garantía de un resultado determinado.</div>
  <div class="garantia"><b>Garantía.</b> Esta corona cuenta con una garantía clínica <b>escalonada</b>, siempre que el paciente cumpla las condiciones de seguimiento:
<br>• <b>0 a 6 meses: 100%</b>, condicionada a haber asistido a la <b>consulta de seguimiento a las 2 semanas</b> y, en pacientes con <b>bruxismo</b>, a haberse realizado la <b>guarda nocturna indicada</b> para proteger la restauración.
<br>• <b>6 a 12 meses: 50%.</b>
<br>• <b>12 a 24 meses: 25%.</b>
<br>La garantía disminuye con el tiempo porque un problema atribuible a la colocación inicial se manifiesta dentro de los primeros 6 meses; posteriormente, la aparición de caries alrededor de la corona o su fractura se asocian al cuidado e higiene del paciente. Para mantener la garantía se requiere acudir a <b>revisión y limpieza dental a los 6 meses</b>.
<br><b>La garantía no aplica</b> ante traumatismos, bruxismo no controlado (sin guarda), higiene deficiente, caries nueva, fractura por morder objetos duros o incumplimiento de indicaciones y citas de control.
<br><b>Exclusión importante:</b> cuando la corona se coloca sobre un diente <b>sin endodoncia previa</b>, no existe forma de diagnosticar de antemano cómo reaccionará el nervio (pulpa) del diente. Por ello, <b>si posteriormente el diente requiere endodoncia y es necesario retirar la corona para realizarla, ese procedimiento no tiene cobertura</b> dentro de la garantía.
<br>En implantes, la garantía del 100% durante los primeros 6 meses queda condicionada a seguir las indicaciones (no fumar, no consumir alcohol en el periodo indicado, higiene y citas de control).</div>
  <div class="acept"><b>Aceptación.</b> Manifiesto que la información me fue explicada en lenguaje comprensible, que se resolvieron mis dudas y que comprendo los alcances, riesgos, beneficios y limitaciones del procedimiento. <b>Autorizo</b> su realización, <b>así como la atención de las contingencias y urgencias</b> que pudieran derivarse, conforme al principio de libertad prescriptiva del personal de salud.</div>
  <div class="box"><b>Revocación.</b> Podré revocar este consentimiento en cualquier momento previo al inicio del procedimiento, sin que ello afecte la atención que requiera. Tratándose de paciente <b>menor de edad</b> o incapaz, el documento será suscrito por el padre, madre, tutor o representante legal.</div>
  <div class="postop"><div class="postop-h">Indicaciones Postoperatorias</div><div class="postop-t">Cuidados después de la Corona de Zirconia</div><ul><li>Con la <b>corona provisional</b>: evite alimentos pegajosos o duros de ese lado y tenga cuidado con el hilo dental para no desprenderla.</li><li>Es normal cierta <b>sensibilidad</b> tras la preparación y tras cementar la corona definitiva.</li><li>Si la <b>mordida se siente alta</b> o molesta al cerrar, comuníquese para ajustarla.</li><li>Mantenga excelente higiene alrededor de la corona: cepillado e hilo dental diario.</li><li>Si tiene bruxismo, use la <b>guarda</b> nocturna indicada para proteger la corona.</li><li>Acuda a su <b>revisión a las 2 semanas</b> y a su <b>limpieza a los 6 meses</b> (requisito de garantía).</li><li><b>Técnica de higiene:</b> cepille al menos dos veces al día con técnica adecuada, use <b>hilo dental</b> a diario y, de ser posible, <b>irrigador bucal</b> para limpiar entre los dientes y alrededor de la restauración. Una buena higiene es indispensable para la duración del tratamiento.</li><li>Comuníquese si la corona se desprende, se fractura o hay dolor. <b>Tel. 663 118 0376.</b></li></ul></div>
  <div class="box" style="margin-top:14px"><b>Constancia de indicaciones:</b> confirmo que se me entregaron y explicaron las indicaciones postoperatorias, las comprendí y me comprometo a seguirlas.</div>
  `,
  // ===== EXTRACCION =====
  extraccion: (d)=>`
  <p>Yo, <b>${esc(d.pacienteNombre||'__________')}</b>, con fecha de nacimiento <b>${d.fechaNac||'____________'}</b>, he sido informado(a) por la <b>Dra. Itzel Montserrat Gallegos Mares</b> (Céd. Prof. 13619032) y otorgo mi consentimiento para la realización de la <b>extracción (exodoncia)</b> en el/los órgano(s) dentario(s) ${d.diente?('<b>'+esc(d.diente)+'</b>'):'(por definir)'}, en los términos siguientes.</p>
<h4>1. Descripción del procedimiento</h4>
<p>Consiste en retirar el diente de su alvéolo bajo anestesia local. Según el caso, puede ser <b>simple</b> o <b>quirúrgica</b>, y requerir seccionar el diente, despegar la encía o retirar hueso para su extracción.</p>
<h4>2. Beneficios esperados</h4>
<p>Eliminar el foco de dolor o infección, evitar daño a estructuras vecinas y permitir la rehabilitación posterior del espacio.</p>
<h4>3. Riesgos y posibles complicaciones</h4>
<ul><li>Dolor, inflamación, hematoma y sangrado postoperatorio.</li><li><b>Alveolitis</b> (alvéolo seco) o infección.</li><li>Lesión a dientes o restauraciones vecinas.</li><li>Fractura de la raíz, del hueso o de la tuberosidad; posibilidad de dejar fragmentos radiculares cuando su remoción implique mayor riesgo.</li><li><b>Parestesia</b> (adormecimiento temporal o, raramente, permanente) de labio, lengua o mentón por proximidad a nervios.</li><li>Comunicación con el seno maxilar en dientes superiores posteriores.</li><li>Trismus (dificultad temporal para abrir la boca).</li><li>Reacción a la anestesia o medicamentos.</li></ul>
<h4>4. Alternativas</h4>
<p>Tratamiento de conductos y restauración cuando el diente sea recuperable, u otras opciones según el caso; o no realizar la extracción, con riesgo de progresión de la infección y dolor.</p>
<h4>5. Limitaciones</h4>
<p>Tras la extracción conviene valorar la rehabilitación del espacio (implante, puente o prótesis) para evitar migración de dientes y pérdida ósea. La cicatrización depende de la salud y los cuidados del paciente.</p>

  <h4>Revisión postoperatoria y seguimiento</h4>
  <div class="box">Toda consulta de revisión o seguimiento posterior al tratamiento tiene un costo de <b>$200 MXN</b> (menor al de una consulta inicial). Esta revisión es un control clínico para detectar y atender oportunamente cualquier eventualidad, y no representa garantía de un resultado determinado.</div>
  
  <div class="acept"><b>Aceptación.</b> Manifiesto que la información me fue explicada en lenguaje comprensible, que se resolvieron mis dudas y que comprendo los alcances, riesgos, beneficios y limitaciones del procedimiento. <b>Autorizo</b> su realización, <b>así como la atención de las contingencias y urgencias</b> que pudieran derivarse, conforme al principio de libertad prescriptiva del personal de salud.</div>
  <div class="box"><b>Revocación.</b> Podré revocar este consentimiento en cualquier momento previo al inicio del procedimiento, sin que ello afecte la atención que requiera. Tratándose de paciente <b>menor de edad</b> o incapaz, el documento será suscrito por el padre, madre, tutor o representante legal.</div>
  <div class="postop"><div class="postop-h">Indicaciones Postoperatorias</div><div class="postop-t">Cuidados después de una Extracción</div><ul><li>Muerda la gasa con firmeza 30-45 minutos; cámbiela si se satura. Un ligero sangrado las primeras horas es normal.</li><li><b>No escupa, no succione con popote ni se enjuague fuerte</b> las primeras 24 horas, para no desprender el coágulo.</li><li>No fume ni tome alcohol al menos 48-72 horas (favorecen la alveolitis y retrasan la cicatrización).</li><li>Aplique frío externo intermitente las primeras horas para reducir la inflamación.</li><li>Dieta blanda y fría/tibia el primer día; evite alimentos duros, calientes o irritantes y masticar del lado tratado.</li><li>A partir del día siguiente, enjuagues suaves con agua tibia con sal si se le indica.</li><li><b>Higiene:</b> reanude el cepillado e <b>hilo dental</b> con cuidado en la zona; una buena higiene previene infección y favorece la cicatrización.</li><li>Tome los medicamentos indicados. Comuníquese si hay dolor intenso que no cede, sangrado abundante, fiebre o inflamación creciente. <b>Tel. 663 118 0376.</b></li></ul></div>
  <div class="box" style="margin-top:14px"><b>Constancia de indicaciones:</b> confirmo que se me entregaron y explicaron las indicaciones postoperatorias, las comprendí y me comprometo a seguirlas.</div>
  `,
  // ===== LIMPIEZA =====
  limpieza: (d)=>`
  <p>Yo, <b>${esc(d.pacienteNombre||'__________')}</b>, con fecha de nacimiento <b>${d.fechaNac||'____________'}</b>, he sido informado(a) por la <b>Dra. Itzel Montserrat Gallegos Mares</b> (Céd. Prof. 13619032) y otorgo mi consentimiento para la realización de una <b>limpieza dental con ultrasonido</b>, en los términos siguientes.</p>
<h4>1. Descripción del procedimiento</h4>
<p>Consiste en eliminar la <b>placa y el sarro (cálculo)</b> acumulados sobre los dientes y la línea de la encía, mediante un equipo de <b>ultrasonido</b> y pulido. No es un raspado periodontal profundo.</p>
<h4>2. Beneficios esperados</h4>
<p>Encías más sanas, menor sangrado e inflamación, aliento más fresco y prevención de caries y enfermedad de las encías.</p>
<h4>3. Riesgos y posibles complicaciones</h4>
<ul><li>Sensibilidad temporal al frío o al tacto, sobre todo si hay recesión de encías.</li><li>Sangrado leve de encías inflamadas durante y después de la limpieza.</li><li>Al retirar sarro abundante pueden hacerse evidentes espacios o movilidad que ya existían y estaban cubiertos.</li><li>Posible necesidad de un <b>tratamiento periodontal más profundo</b> (raspado y alisado) si la enfermedad está avanzada.</li></ul>
<h4>4. Alternativas</h4>
<p>Profilaxis simple con cepillo y pasta (sin ultrasonido) en casos muy leves, o tratamiento periodontal cuando se requiera; o no realizarla, con riesgo de avance de la enfermedad de las encías.</p>
<h4>5. Limitaciones</h4>
<p>La limpieza no detiene por sí sola la enfermedad de las encías sin una higiene adecuada en casa y citas de mantenimiento periódicas.</p>

  <h4>Revisión postoperatoria y seguimiento</h4>
  <div class="box">Toda consulta de revisión o seguimiento posterior al tratamiento tiene un costo de <b>$200 MXN</b> (menor al de una consulta inicial). Esta revisión es un control clínico para detectar y atender oportunamente cualquier eventualidad, y no representa garantía de un resultado determinado.</div>
  
  <div class="acept"><b>Aceptación.</b> Manifiesto que la información me fue explicada en lenguaje comprensible, que se resolvieron mis dudas y que comprendo los alcances, riesgos, beneficios y limitaciones del procedimiento. <b>Autorizo</b> su realización, <b>así como la atención de las contingencias y urgencias</b> que pudieran derivarse, conforme al principio de libertad prescriptiva del personal de salud.</div>
  <div class="box"><b>Revocación.</b> Podré revocar este consentimiento en cualquier momento previo al inicio del procedimiento, sin que ello afecte la atención que requiera. Tratándose de paciente <b>menor de edad</b> o incapaz, el documento será suscrito por el padre, madre, tutor o representante legal.</div>
  <div class="postop"><div class="postop-h">Indicaciones Postoperatorias</div><div class="postop-t">Cuidados después de una Limpieza Dental</div><ul><li>Es normal cierta <b>sensibilidad</b> y ligero sangrado de encías durante 1-2 días.</li><li>Mantenga buena higiene: cepillado e hilo dental diario.</li><li>Si se le indica, enjuague con agua tibia con sal o el enjuague recomendado.</li><li>Evite alimentos muy fríos, calientes o irritantes si hay sensibilidad.</li><li>Acuda a sus limpiezas de mantenimiento según se le indique (por lo general cada 6 meses).</li><li><b>Técnica de higiene:</b> cepille al menos dos veces al día con técnica adecuada, use <b>hilo dental</b> a diario y, de ser posible, <b>irrigador bucal</b> para limpiar entre los dientes y alrededor de la restauración. Una buena higiene es indispensable para la duración del tratamiento.</li><li>Comuníquese si la sensibilidad o el sangrado persisten varios días. <b>Tel. 663 118 0376.</b></li></ul></div>
  <div class="box" style="margin-top:14px"><b>Constancia de indicaciones:</b> confirmo que se me entregaron y explicaron las indicaciones postoperatorias, las comprendí y me comprometo a seguirlas.</div>
  `,
  // ===== BLANQ_PROFILAXIS =====
  blanq_profilaxis: (d)=>`
  <p>Yo, <b>${esc(d.pacienteNombre||'__________')}</b>, con fecha de nacimiento <b>${d.fechaNac||'____________'}</b>, he sido informado(a) por la <b>Dra. Itzel Montserrat Gallegos Mares</b> (Céd. Prof. 13619032) y otorgo mi consentimiento para la realización de un <b>blanqueamiento dental precedido de profilaxis simple</b>, en los términos siguientes.</p>
<h4>1. Descripción del procedimiento</h4>
<p>Primero se realiza una <b>profilaxis simple</b> (pulido con cepillo y pasta, sin ultrasonido ni remoción de sarro). Después se protegen la encía y los labios y se aplica sobre los dientes un <b>gel blanqueador a base de peróxido</b>, que penetra en el esmalte y aclara los pigmentos y manchas acumulados, dejando el diente más blanco.</p><p>El procedimiento tiene una <b>duración aproximada de 30 a 45 minutos</b>. El tiempo que el gel permanece en contacto con los dientes influye directamente en el resultado: <b>a mayor tolerancia del paciente durante la sesión, mejor es el aclaramiento</b>. Si el paciente decide suspender la sesión antes de completarla (por molestia o sensibilidad), ello es ajeno al consultorio; <b>el tiempo restante no se conserva ni se reembolsa</b> para una sesión posterior.</p>
<h4>2. Resultado esperado</h4>
<p>El aclaramiento esperado es de aproximadamente <b>1 a 3 tonos</b>, resultado <b>variable e individual</b> que depende de las características propias del esmalte de cada paciente.</p>
<p>El blanqueamiento actúa <b>únicamente sobre el diente natural</b> y <b>no aclara restauraciones previas</b> (resinas, incrustaciones, carillas, coronas u obturaciones); de existir en zonas visibles, éstas podrían requerir sustitución posterior para igualar el tono, con costo independiente.</p>
<p>Si el paciente desea un tono más claro al obtenido, deberá <b>comunicarlo a la odontóloga</b> para programar <b>otra sesión de blanqueamiento en consultorio</b> o un tratamiento de <b>blanqueamiento en casa con guardas</b>; en ambos casos con <b>costo adicional, no incluido</b> en este tratamiento. No se garantiza un tono específico.</p>
<h4>3. Riesgos y posibles complicaciones</h4>
<ul>
<li><b>Hipersensibilidad dentinaria transitoria</b>, principalmente al frío, de intensidad variable; suele ceder en horas o pocos días.</li>
<li>Irritación o blanqueamiento reversible de la <b>encía, labios o mucosa</b> por contacto con el gel.</li>
<li>Respuesta <b>limitada</b> en manchas internas del diente (por tetraciclinas o fluorosis).</li>
<li>El color puede <b>regresar parcialmente</b> con el tiempo, sobre todo con café, té, vino tinto o tabaco.</li>
<li>No se recomienda en embarazo, lactancia, sensibilidad severa previa o caries sin tratar.</li>
</ul>
<h4>4. Alternativas</h4>
<p>Otra sesión de blanqueamiento en consultorio, o blanqueamiento en casa con guardas (con costo adicional); o no realizar el procedimiento.</p>
<h4>5. Limitaciones y garantía</h4>
<p>El blanqueamiento no es permanente y su duración depende de los hábitos del paciente. <b>Este tratamiento no cuenta con garantía sobre el resultado</b>, ya que el aclaramiento depende de las características individuales del esmalte de cada persona.</p>

  <h4>Revisión postoperatoria y seguimiento</h4>
  <div class="box">Toda consulta de revisión o seguimiento posterior al tratamiento tiene un costo de <b>$200 MXN</b> (menor al de una consulta inicial). Esta revisión es un control clínico para detectar y atender oportunamente cualquier eventualidad, y no representa garantía de un resultado determinado.</div>
  <div class="acept"><b>Aceptación.</b> Manifiesto que la información me fue explicada en lenguaje comprensible, que se resolvieron mis dudas y que comprendo los alcances, riesgos, beneficios y limitaciones del procedimiento. <b>Autorizo</b> su realización, <b>así como la atención de las contingencias y urgencias</b> que pudieran derivarse, conforme al principio de libertad prescriptiva del personal de salud.</div>
  <div class="box"><b>Revocación.</b> Podré revocar este consentimiento en cualquier momento previo al inicio del procedimiento, sin que ello afecte la atención que requiera. Tratándose de paciente <b>menor de edad</b> o incapaz, el documento será suscrito por el padre, madre, tutor o representante legal.</div>
  <div class="postop"><div class="postop-h">Indicaciones Postoperatorias</div><div class="postop-t">Cuidados después del Blanqueamiento</div><ul><li>Mantenga una <b>dieta blanca durante 48 horas</b>: evite café, té, vino tinto, refrescos de cola, salsas oscuras, betabel, frutos rojos y tabaco.</li><li>Es normal cierta <b>sensibilidad al frío</b> los primeros días; de indicarse, use pasta para dientes sensibles.</li><li>Evite alimentos y bebidas muy fríos o muy calientes mientras dure la sensibilidad.</li><li>Mantenga higiene con cepillado suave.</li><li>Comuníquese si la sensibilidad es intensa o persiste varios días. <b>Tel. 663 118 0376.</b></li></ul></div>
  <div class="box" style="margin-top:14px"><b>Constancia de indicaciones:</b> confirmo que se me entregaron y explicaron las indicaciones postoperatorias, las comprendí y me comprometo a seguirlas.</div>
  `,
  // ===== BLANQ_LIMPIEZA =====
  blanq_limpieza: (d)=>`
  <p>Yo, <b>${esc(d.pacienteNombre||'__________')}</b>, con fecha de nacimiento <b>${d.fechaNac||'____________'}</b>, he sido informado(a) por la <b>Dra. Itzel Montserrat Gallegos Mares</b> (Céd. Prof. 13619032) y otorgo mi consentimiento para la realización de un <b>blanqueamiento dental precedido de limpieza con ultrasonido</b>, en los términos siguientes.</p>
<h4>1. Descripción del procedimiento</h4>
<p>Primero se realiza una <b>limpieza con ultrasonido</b> para eliminar placa y sarro. Después se protegen la encía y los labios y se aplica sobre los dientes un <b>gel blanqueador a base de peróxido</b>, que penetra en el esmalte y aclara los pigmentos y manchas acumulados, dejando el diente más blanco.</p><p>El procedimiento tiene una <b>duración aproximada de 30 a 45 minutos</b>. El tiempo que el gel permanece en contacto con los dientes influye directamente en el resultado: <b>a mayor tolerancia del paciente durante la sesión, mejor es el aclaramiento</b>. Si el paciente decide suspender la sesión antes de completarla (por molestia o sensibilidad), ello es ajeno al consultorio; <b>el tiempo restante no se conserva ni se reembolsa</b> para una sesión posterior.</p>
<h4>2. Resultado esperado</h4>
<p>El aclaramiento esperado es de aproximadamente <b>1 a 3 tonos</b>, resultado <b>variable e individual</b> que depende de las características propias del esmalte de cada paciente.</p>
<p>El blanqueamiento actúa <b>únicamente sobre el diente natural</b> y <b>no aclara restauraciones previas</b> (resinas, incrustaciones, carillas, coronas u obturaciones); de existir en zonas visibles, éstas podrían requerir sustitución posterior para igualar el tono, con costo independiente.</p>
<p>Si el paciente desea un tono más claro al obtenido, deberá <b>comunicarlo a la odontóloga</b> para programar <b>otra sesión de blanqueamiento en consultorio</b> o un tratamiento de <b>blanqueamiento en casa con guardas</b>; en ambos casos con <b>costo adicional, no incluido</b> en este tratamiento. No se garantiza un tono específico.</p>
<h4>3. Riesgos y posibles complicaciones</h4>
<ul>
<li><b>Hipersensibilidad dentinaria transitoria</b>, principalmente al frío, de intensidad variable; suele ceder en horas o pocos días.</li>
<li>Irritación o blanqueamiento reversible de la <b>encía, labios o mucosa</b> por contacto con el gel.</li>
<li>Respuesta <b>limitada</b> en manchas internas del diente (por tetraciclinas o fluorosis).</li>
<li>El color puede <b>regresar parcialmente</b> con el tiempo, sobre todo con café, té, vino tinto o tabaco.</li>
<li>No se recomienda en embarazo, lactancia, sensibilidad severa previa o caries sin tratar.</li>
<li>Sangrado leve de encías y sensibilidad por la limpieza con ultrasonido, si hay inflamación previa.</li></ul>
<h4>4. Alternativas</h4>
<p>Otra sesión de blanqueamiento en consultorio, o blanqueamiento en casa con guardas (con costo adicional); o no realizar el procedimiento.</p>
<h4>5. Limitaciones y garantía</h4>
<p>El blanqueamiento no es permanente y su duración depende de los hábitos del paciente. <b>Este tratamiento no cuenta con garantía sobre el resultado</b>, ya que el aclaramiento depende de las características individuales del esmalte de cada persona.</p>

  <h4>Revisión postoperatoria y seguimiento</h4>
  <div class="box">Toda consulta de revisión o seguimiento posterior al tratamiento tiene un costo de <b>$200 MXN</b> (menor al de una consulta inicial). Esta revisión es un control clínico para detectar y atender oportunamente cualquier eventualidad, y no representa garantía de un resultado determinado.</div>
  <div class="acept"><b>Aceptación.</b> Manifiesto que la información me fue explicada en lenguaje comprensible, que se resolvieron mis dudas y que comprendo los alcances, riesgos, beneficios y limitaciones del procedimiento. <b>Autorizo</b> su realización, <b>así como la atención de las contingencias y urgencias</b> que pudieran derivarse, conforme al principio de libertad prescriptiva del personal de salud.</div>
  <div class="box"><b>Revocación.</b> Podré revocar este consentimiento en cualquier momento previo al inicio del procedimiento, sin que ello afecte la atención que requiera. Tratándose de paciente <b>menor de edad</b> o incapaz, el documento será suscrito por el padre, madre, tutor o representante legal.</div>
  <div class="postop"><div class="postop-h">Indicaciones Postoperatorias</div><div class="postop-t">Cuidados después del Blanqueamiento con Limpieza</div><ul><li>Mantenga una <b>dieta blanca durante 48 horas</b>: evite café, té, vino tinto, refrescos de cola, salsas oscuras, betabel, frutos rojos y tabaco.</li><li>Es normal ligera <b>sensibilidad de encías</b> tras la limpieza con ultrasonido por 1-2 días.</li><li>Es normal cierta <b>sensibilidad al frío</b> los primeros días; de indicarse, use pasta para dientes sensibles.</li><li>Evite alimentos y bebidas muy fríos o muy calientes mientras dure la sensibilidad.</li><li>Mantenga higiene con cepillado suave.</li><li>Comuníquese si la sensibilidad es intensa o persiste varios días. <b>Tel. 663 118 0376.</b></li></ul></div>
  <div class="box" style="margin-top:14px"><b>Constancia de indicaciones:</b> confirmo que se me entregaron y explicaron las indicaciones postoperatorias, las comprendí y me comprometo a seguirlas.</div>
  `,
  // ===== IMPLANTE =====
  implante: (d)=>`
  <p>Yo, <b>${esc(d.pacienteNombre||'__________')}</b>, con fecha de nacimiento <b>${d.fechaNac||'____________'}</b>, he sido informado(a) por la <b>Dra. Itzel Montserrat Gallegos Mares</b> (Céd. Prof. 13619032) y otorgo mi consentimiento para la <b>colocación de implante(s) dental(es)</b> en la zona del/los órgano(s) dentario(s) ${d.diente?('<b>'+esc(d.diente)+'</b>'):'(por definir)'}, en los términos siguientes.</p>
<h4>1. Descripción del procedimiento</h4>
<p>Un implante es un <b>tornillo de titanio</b> que se coloca en el hueso, bajo anestesia local, para sustituir la raíz de un diente ausente. La cirugía puede realizarla la doctora o un <b>especialista</b> que colabora con el consultorio, según el caso.</p><p>Después de la cirugía se espera a que el hueso se una al implante (<b>osteointegración</b>), por lo general de <b>3 a 6 meses</b>. Posteriormente se coloca el aditamento y la <b>corona o prótesis</b>. Algunos casos requieren tomografía, <b>injerto de hueso</b> o elevación del seno maxilar, antes o durante la misma cirugía.</p>
<h4>2. Beneficios esperados</h4>
<p>Reponer el diente ausente sin desgastar los dientes vecinos, recuperar la función al masticar y la apariencia, y ayudar a conservar el hueso de la zona.</p>
<h4>3. Riesgos y posibles complicaciones</h4>
<ul><li>Dolor, inflamación, hematoma y sangrado postoperatorio.</li><li>Infección de la zona.</li><li><b>Falta de integración</b> del implante con el hueso o pérdida del implante, que obliga a retirarlo y valorar de nuevo el caso.</li><li><b>Parestesia</b> (adormecimiento temporal o, raramente, permanente) de labio, lengua o mentón por proximidad a nervios.</li><li>Comunicación con el seno maxilar o sinusitis en la zona superior posterior.</li><li>Lesión a dientes o restauraciones vecinas.</li><li>Aflojamiento o fractura de tornillos, aditamentos, corona o implante.</li><li><b>Periimplantitis</b>: inflamación e infección alrededor del implante con pérdida de hueso, sobre todo con higiene deficiente o tabaquismo.</li><li>Recesión de la encía o resultado estético limitado por la cantidad de hueso y encía disponibles.</li><li>Reacción a la anestesia o medicamentos.</li></ul>
<h4>4. Lo que debe informar antes de la cirugía</h4>
<p>El riesgo de falla aumenta con el <b>tabaquismo</b>, la <b>diabetes no controlada</b>, la radioterapia en cabeza o cuello, el bruxismo y la enfermedad de las encías. Informe a la doctora si toma o ha tomado <b>medicamentos para la osteoporosis</b> (bifosfonatos o denosumab), <b>anticoagulantes</b> o cualquier otro medicamento, y si está o podría estar embarazada.</p>
<h4>5. Alternativas</h4>
<p>Puente fijo, prótesis removible, o no reponer el diente, con riesgo de pérdida de hueso y movimiento de los dientes vecinos.</p>
<h4>6. Limitaciones</h4>
<p>El tratamiento se realiza por etapas, y <b>el injerto, el aditamento y la corona se incluyen sólo si así lo indica su plan de tratamiento por escrito</b>. La unión del hueso con el implante depende de la salud, los hábitos y los cuidados de cada paciente. Si el implante no se integra, aplica la garantía descrita en este documento, siempre que se cumplan sus condiciones. Un implante requiere revisiones y limpiezas periódicas de por vida.</p>
  <div class="garantia"><b>Garantía.</b> El implante cuenta con una garantía clínica <b>escalonada</b>, siempre que el paciente cumpla las condiciones de seguimiento:
<br>• <b>0 a 6 meses: 100%</b>, condicionada a haber asistido a la <b>consulta de seguimiento a las 2 semanas</b> y, en pacientes con <b>bruxismo</b>, a haberse realizado la <b>guarda nocturna indicada</b>.
<br>• <b>6 a 12 meses: 50%.</b>
<br>• <b>12 a 24 meses: 25%.</b>
<br>Para mantener la garantía se requiere acudir a <b>revisión y limpieza dental a los 6 meses</b>.
<br><b>La garantía no aplica</b> ante traumatismos, bruxismo no controlado (sin guarda), higiene deficiente, caries nueva, fractura por morder objetos duros o incumplimiento de indicaciones y citas de control.
<br><b>En implantes</b>, la garantía incluye la falta de integración con el hueso, <b>siempre y cuando el paciente haya seguido las instrucciones de higiene y cuidados</b> (entre ellas no fumar ni consumir alcohol en el periodo indicado) <b>y haya asistido a su cita de seguimiento cuando se le solicitó</b>.
<br>La cita de retiro de suturas no tiene costo. Las citas de seguimiento sí tienen costo.</div>
  <h4>Revisión postoperatoria y seguimiento</h4>
  <div class="box">Toda consulta de revisión o seguimiento posterior al tratamiento tiene un costo de <b>$200 MXN</b> (menor al de una consulta inicial). Esta revisión es un control clínico para detectar y atender oportunamente cualquier eventualidad, y no representa garantía de un resultado determinado.</div>
  
  <div class="acept"><b>Aceptación.</b> Manifiesto que la información me fue explicada en lenguaje comprensible, que se resolvieron mis dudas y que comprendo los alcances, riesgos, beneficios y limitaciones del procedimiento. <b>Autorizo</b> su realización, <b>así como la atención de las contingencias y urgencias</b> que pudieran derivarse, conforme al principio de libertad prescriptiva del personal de salud.</div>
  <div class="box"><b>Revocación.</b> Podré revocar este consentimiento en cualquier momento previo al inicio del procedimiento, sin que ello afecte la atención que requiera. Tratándose de paciente <b>menor de edad</b> o incapaz, el documento será suscrito por el padre, madre, tutor o representante legal.</div>
  <div class="postop"><div class="postop-h">Indicaciones Postoperatorias</div><div class="postop-t">Cuidados después de la Colocación de un Implante</div><ul><li>Muerda la gasa con firmeza 30-45 minutos. Un ligero sangrado las primeras horas es normal.</li><li><b>No escupa, no succione con popote ni se enjuague fuerte</b> las primeras 24 horas.</li><li>Aplique frío externo intermitente las primeras horas; la inflamación suele ser mayor al segundo o tercer día.</li><li>Dieta blanda y fría o tibia los primeros días, y <b>no mastique sobre la zona</b> hasta que se le indique.</li><li><b>No fume ni consuma alcohol</b> durante el periodo indicado: es una de las principales causas de pérdida del implante.</li><li>Evite el ejercicio intenso al menos 48-72 horas.</li><li>Tome los medicamentos indicados, completos y a sus horas.</li><li>Cepille los demás dientes con normalidad y limpie la zona sólo como se le indicó; no toque los puntos ni el tornillo de cicatrización.</li><li>Acuda al retiro de puntos y a todas sus citas de control.</li><li>Comuníquese si hay sangrado abundante, dolor que aumenta después del tercer día, fiebre, pus, <b>adormecimiento que no cede</b> o si siente que el implante se mueve. <b>Tel. 663 118 0376.</b></li></ul></div>
  <div class="box" style="margin-top:14px"><b>Constancia de indicaciones:</b> confirmo que se me entregaron y explicaron las indicaciones, las comprendí y me comprometo a seguirlas.</div>
  `,
  // ===== CARILLA =====
  carilla: (d)=>`
  <p>Yo, <b>${esc(d.pacienteNombre||'__________')}</b>, con fecha de nacimiento <b>${d.fechaNac||'____________'}</b>, he sido informado(a) por la <b>Dra. Itzel Montserrat Gallegos Mares</b> (Céd. Prof. 13619032) y otorgo mi consentimiento para la colocación de <b>carilla(s) dental(es)</b> en el/los órgano(s) dentario(s) ${d.diente?('<b>'+esc(d.diente)+'</b>'):'(por definir)'}, en los términos siguientes.</p>
<h4>1. Descripción del procedimiento</h4>
<p>Las carillas son <b>láminas delgadas de cerámica o resina</b> que se adhieren a la cara visible de los dientes para mejorar su forma, tamaño y color. Según el caso, se retira una <b>capa delgada de esmalte</b>, se toma una impresión o escaneo, se colocan provisionales y en una cita posterior se cementan las definitivas.</p><p>Cuando se desgasta esmalte, el procedimiento es <b>irreversible</b>: el diente siempre necesitará estar cubierto por una carilla u otra restauración.</p>
<h4>2. Beneficios esperados</h4>
<p>Mejorar la forma, el tamaño, el color y la armonía de los dientes visibles con un desgaste menor al de una corona.</p>
<h4>3. Riesgos y posibles complicaciones</h4>
<ul><li>Sensibilidad al frío, calor o presión, generalmente transitoria.</li><li>Posible <b>inflamación del nervio</b> (pulpitis) que requiera tratamiento de conductos.</li><li>Desprendimiento, astillado o fractura de la carilla ante fuerzas excesivas, bruxismo o golpes.</li><li>Desprendimiento de los provisionales entre citas.</li><li>Inflamación o recesión de la encía, que puede dejar visible el borde de la carilla.</li><li>Caries en el borde si la higiene es deficiente.</li><li>Pigmentación del borde con el tiempo; en carillas de resina, también cambio de color y pérdida de brillo.</li><li>Ligera variación de color respecto a los dientes vecinos.</li></ul>
<h4>4. Alternativas</h4>
<p>Blanqueamiento, restauraciones directas con resina, ortodoncia o coronas, según el caso; o no realizar el tratamiento.</p>
<h4>5. Aprobación de forma y color</h4>
<p>La forma, el tamaño y el color se revisan con el paciente <b>antes de cementar</b>. Una vez cementadas, los cambios por preferencia estética requieren hacer carillas nuevas, con <b>costo adicional</b>. Las carillas <b>no se blanquean</b>: si desea dientes más claros, el blanqueamiento debe hacerse antes.</p>
<h4>6. Limitaciones</h4>
<p>La duración depende de la higiene, la mordida, los hábitos (morder uñas, hielo o plumas) y las citas de control. En pacientes con <b>bruxismo</b>, la <b>guarda nocturna</b> es indispensable. No se garantiza un resultado estético determinado.</p>
  <div class="garantia"><b>Garantía.</b> Las carillas cuentan con una garantía clínica <b>escalonada</b>, siempre que el paciente cumpla las condiciones de seguimiento:
<br>• <b>0 a 6 meses: 100%</b>, condicionada a haber asistido a la <b>consulta de seguimiento a las 2 semanas</b> y, en pacientes con <b>bruxismo</b>, a haberse realizado la <b>guarda nocturna indicada</b>.
<br>• <b>6 a 12 meses: 50%.</b>
<br>• <b>12 a 24 meses: 25%.</b>
<br>Para mantener la garantía se requiere acudir a <b>revisión y limpieza dental a los 6 meses</b>.
<br><b>La garantía no aplica</b> ante traumatismos, bruxismo no controlado (sin guarda), higiene deficiente, caries nueva, fractura por morder objetos duros o incumplimiento de indicaciones y citas de control.</div>
  <h4>Revisión postoperatoria y seguimiento</h4>
  <div class="box">Toda consulta de revisión o seguimiento posterior al tratamiento tiene un costo de <b>$200 MXN</b> (menor al de una consulta inicial). Esta revisión es un control clínico para detectar y atender oportunamente cualquier eventualidad, y no representa garantía de un resultado determinado.</div>
  
  <div class="acept"><b>Aceptación.</b> Manifiesto que la información me fue explicada en lenguaje comprensible, que se resolvieron mis dudas y que comprendo los alcances, riesgos, beneficios y limitaciones del procedimiento. <b>Autorizo</b> su realización, <b>así como la atención de las contingencias y urgencias</b> que pudieran derivarse, conforme al principio de libertad prescriptiva del personal de salud.</div>
  <div class="box"><b>Revocación.</b> Podré revocar este consentimiento en cualquier momento previo al inicio del procedimiento, sin que ello afecte la atención que requiera. Tratándose de paciente <b>menor de edad</b> o incapaz, el documento será suscrito por el padre, madre, tutor o representante legal.</div>
  <div class="postop"><div class="postop-h">Indicaciones Postoperatorias</div><div class="postop-t">Cuidados después de las Carillas</div><ul><li>Con los <b>provisionales</b>: evite alimentos duros o pegajosos y tenga cuidado con el hilo dental.</li><li>Es normal cierta <b>sensibilidad</b> los primeros días.</li><li>No muerda objetos ni alimentos duros con los dientes de enfrente (hielo, uñas, plumas, huesos); corte en trozos los alimentos firmes.</li><li>Si son de <b>resina</b>, evite café, té, vino tinto y tabaco las primeras 48 horas y modérelos después.</li><li>Si tiene bruxismo, use su <b>guarda nocturna</b> todas las noches.</li><li>Si siente la <b>mordida alta</b> o un borde áspero, comuníquese para ajustarlo.</li><li>Acuda a su <b>revisión a las 2 semanas</b> y a su <b>limpieza a los 6 meses</b> (requisito de garantía).</li><li><b>Técnica de higiene:</b> cepille al menos dos veces al día con técnica adecuada, use <b>hilo dental</b> a diario y, de ser posible, <b>irrigador bucal</b> para limpiar entre los dientes. Una buena higiene es indispensable para la duración del tratamiento.</li><li>Comuníquese si una carilla se mueve, se desprende o se fractura; si se desprende, guárdela y no intente pegarla. <b>Tel. 663 118 0376.</b></li></ul></div>
  <div class="box" style="margin-top:14px"><b>Constancia de indicaciones:</b> confirmo que se me entregaron y explicaron las indicaciones, las comprendí y me comprometo a seguirlas.</div>
  `,
  // ===== INCRUSTACION =====
  incrustacion: (d)=>`
  <p>Yo, <b>${esc(d.pacienteNombre||'__________')}</b>, con fecha de nacimiento <b>${d.fechaNac||'____________'}</b>, he sido informado(a) por la <b>Dra. Itzel Montserrat Gallegos Mares</b> (Céd. Prof. 13619032) y otorgo mi consentimiento para la colocación de una <b>incrustación dental</b> en el/los órgano(s) dentario(s) ${d.diente?('<b>'+esc(d.diente)+'</b>'):'(por definir)'}, en los términos siguientes.</p>
<h4>1. Descripción del procedimiento</h4>
<p>Se elimina el tejido dañado o la restauración anterior, se da forma a la cavidad y se toma una impresión o escaneo. En el laboratorio se elabora una pieza a la medida, de <b>cerámica, zirconia o resina</b>, que se adhiere al diente en una cita posterior. Mientras tanto se coloca un <b>material provisional</b>.</p>
<h4>2. Beneficios esperados</h4>
<p>Reconstruir un diente con daño amplio conservando más estructura sana que con una corona, con buen ajuste, resistencia y aspecto natural.</p>
<h4>3. Riesgos y posibles complicaciones</h4>
<ul><li>Sensibilidad al frío, calor o presión, generalmente transitoria.</li><li>Posible <b>inflamación del nervio</b> (pulpitis) que requiera tratamiento de conductos, sobre todo en caries profundas.</li><li>Desprendimiento del material provisional entre citas.</li><li>Desprendimiento o fractura de la incrustación o del diente ante fuerzas excesivas o bruxismo.</li><li>Necesidad de ajustes de la mordida.</li><li>Caries en el borde si la higiene es deficiente.</li><li>Si al retirar el daño el diente resulta más débil de lo previsto, puede requerirse una <b>corona</b> en lugar de la incrustación.</li></ul>
<h4>4. Alternativas</h4>
<p>Restauración directa con resina o corona, según el tamaño del daño; o no realizar el tratamiento, con riesgo de avance de la caries, fractura o pérdida del diente.</p>
<h4>5. Limitaciones</h4>
<p>La duración depende de la higiene, la mordida, los hábitos y las citas de control. En pacientes con <b>bruxismo</b>, la <b>guarda nocturna</b> es necesaria para evitar fracturas.</p>
  <div class="garantia"><b>Garantía.</b> La incrustación cuenta con una garantía clínica <b>escalonada</b>, siempre que el paciente cumpla las condiciones de seguimiento:
<br>• <b>0 a 6 meses: 100%</b>, condicionada a haber asistido a la <b>consulta de seguimiento a las 2 semanas</b> y, en pacientes con <b>bruxismo</b>, a haberse realizado la <b>guarda nocturna indicada</b>.
<br>• <b>6 a 12 meses: 50%.</b>
<br>• <b>12 a 24 meses: 25%.</b>
<br>Para mantener la garantía se requiere acudir a <b>revisión y limpieza dental a los 6 meses</b>.
<br><b>La garantía no aplica</b> ante traumatismos, bruxismo no controlado (sin guarda), higiene deficiente, caries nueva, fractura por morder objetos duros o incumplimiento de indicaciones y citas de control.
<br><b>Exclusión importante:</b> si el diente no tenía endodoncia y posteriormente la requiere, y es necesario retirar o perforar la incrustación para realizarla, ese procedimiento no tiene cobertura dentro de la garantía.</div>
  <h4>Revisión postoperatoria y seguimiento</h4>
  <div class="box">Toda consulta de revisión o seguimiento posterior al tratamiento tiene un costo de <b>$200 MXN</b> (menor al de una consulta inicial). Esta revisión es un control clínico para detectar y atender oportunamente cualquier eventualidad, y no representa garantía de un resultado determinado.</div>
  
  <div class="acept"><b>Aceptación.</b> Manifiesto que la información me fue explicada en lenguaje comprensible, que se resolvieron mis dudas y que comprendo los alcances, riesgos, beneficios y limitaciones del procedimiento. <b>Autorizo</b> su realización, <b>así como la atención de las contingencias y urgencias</b> que pudieran derivarse, conforme al principio de libertad prescriptiva del personal de salud.</div>
  <div class="box"><b>Revocación.</b> Podré revocar este consentimiento en cualquier momento previo al inicio del procedimiento, sin que ello afecte la atención que requiera. Tratándose de paciente <b>menor de edad</b> o incapaz, el documento será suscrito por el padre, madre, tutor o representante legal.</div>
  <div class="postop"><div class="postop-h">Indicaciones Postoperatorias</div><div class="postop-t">Cuidados después de una Incrustación</div><ul><li>Si recibió anestesia, evite masticar y alimentos calientes hasta recuperar la sensibilidad.</li><li>Con el <b>provisional</b>: evite alimentos duros o pegajosos de ese lado y no use hilo dental jalando hacia arriba.</li><li>Es normal cierta <b>sensibilidad</b> los primeros días después de cementarla.</li><li>Si siente la <b>mordida alta</b>, comuníquese para un ajuste; no espere a que moleste.</li><li>Si tiene bruxismo, use su <b>guarda nocturna</b>.</li><li>Acuda a su <b>revisión a las 2 semanas</b> y a su <b>limpieza a los 6 meses</b> (requisito de garantía).</li><li><b>Técnica de higiene:</b> cepille al menos dos veces al día con técnica adecuada, use <b>hilo dental</b> a diario y, de ser posible, <b>irrigador bucal</b> para limpiar entre los dientes. Una buena higiene es indispensable para la duración del tratamiento.</li><li>Comuníquese si hay dolor intenso que no cede, o si la incrustación o el provisional se desprenden o se fracturan. <b>Tel. 663 118 0376.</b></li></ul></div>
  <div class="box" style="margin-top:14px"><b>Constancia de indicaciones:</b> confirmo que se me entregaron y explicaron las indicaciones, las comprendí y me comprometo a seguirlas.</div>
  `,
  // ===== INJERTO =====
  injerto: (d)=>`
  <p>Yo, <b>${esc(d.pacienteNombre||'__________')}</b>, con fecha de nacimiento <b>${d.fechaNac||'____________'}</b>, he sido informado(a) por la <b>Dra. Itzel Montserrat Gallegos Mares</b> (Céd. Prof. 13619032) y otorgo mi consentimiento para la realización de un <b>injerto óseo o de encía</b> en la zona del/los órgano(s) dentario(s) ${d.diente?('<b>'+esc(d.diente)+'</b>'):'(por definir)'}, en los términos siguientes.</p>
<h4>1. Descripción del procedimiento</h4>
<p>Es una cirugía con anestesia local para <b>recuperar hueso o encía</b> en una zona donde se han perdido. La puede realizar la doctora o un <b>especialista</b> que colabora con el consultorio.</p><p>El material puede ser <b>del propio paciente, de donador humano, de origen animal (bovino o porcino) o sintético</b>, y puede cubrirse con una membrana. Si por motivos personales, religiosos o de alergia no acepta alguno de estos orígenes, <b>debe informarlo antes de la cirugía</b>. La cicatrización del hueso toma por lo general de <b>3 a 6 meses</b>; la de la encía, varias semanas.</p>
<h4>2. Beneficios esperados</h4>
<p>Dar volumen y soporte suficientes para colocar un implante, conservar un diente, cubrir una raíz expuesta o mejorar la forma de la encía.</p>
<h4>3. Riesgos y posibles complicaciones</h4>
<ul><li>Dolor, inflamación, hematoma y sangrado postoperatorio.</li><li>Infección.</li><li>Exposición de la membrana o del material, o pérdida de algunas partículas en los primeros días.</li><li><b>Pérdida parcial o total del injerto</b>, con necesidad de repetirlo.</li><li>Reabsorción de parte del volumen obtenido.</li><li>Molestia y sangrado en la <b>zona donadora</b> (paladar u otra) cuando se toma tejido del propio paciente.</li><li><b>Parestesia</b> temporal o, raramente, permanente.</li><li>Comunicación con el seno maxilar o sinusitis en la zona superior posterior.</li><li>Reacción a los materiales, a la anestesia o a los medicamentos.</li></ul>
<h4>4. Lo que debe informar antes de la cirugía</h4>
<p>El <b>tabaquismo</b> y la <b>diabetes no controlada</b> aumentan de forma importante el riesgo de falla. Informe si toma o ha tomado <b>medicamentos para la osteoporosis</b>, <b>anticoagulantes</b> o cualquier otro medicamento, y si está o podría estar embarazada.</p>
<h4>5. Alternativas</h4>
<p>Implantes cortos o en otra posición, puente o prótesis removible, según el caso; o no realizar el injerto, lo que puede impedir la colocación del implante o permitir que avance la pérdida de hueso o encía.</p>
<h4>6. Limitaciones</h4>
<p>La respuesta del hueso y la encía es biológica y varía en cada persona. <b>No se garantiza la cantidad de tejido que se obtendrá</b> ni que no se requiera un segundo injerto, que tendría costo independiente.</p>
  <h4>Revisión postoperatoria y seguimiento</h4>
  <div class="box">Toda consulta de revisión o seguimiento posterior al tratamiento tiene un costo de <b>$200 MXN</b> (menor al de una consulta inicial). Esta revisión es un control clínico para detectar y atender oportunamente cualquier eventualidad, y no representa garantía de un resultado determinado.</div>
  
  <div class="acept"><b>Aceptación.</b> Manifiesto que la información me fue explicada en lenguaje comprensible, que se resolvieron mis dudas y que comprendo los alcances, riesgos, beneficios y limitaciones del procedimiento. <b>Autorizo</b> su realización, <b>así como la atención de las contingencias y urgencias</b> que pudieran derivarse, conforme al principio de libertad prescriptiva del personal de salud.</div>
  <div class="box"><b>Revocación.</b> Podré revocar este consentimiento en cualquier momento previo al inicio del procedimiento, sin que ello afecte la atención que requiera. Tratándose de paciente <b>menor de edad</b> o incapaz, el documento será suscrito por el padre, madre, tutor o representante legal.</div>
  <div class="postop"><div class="postop-h">Indicaciones Postoperatorias</div><div class="postop-t">Cuidados después de un Injerto</div><ul><li>Muerda la gasa con firmeza 30-45 minutos. Un ligero sangrado las primeras horas es normal.</li><li><b>No escupa, no succione con popote ni se enjuague fuerte</b> las primeras 24-48 horas.</li><li>No levante el labio para ver la zona, no toque los puntos ni presione la encía.</li><li>Aplique frío externo intermitente las primeras horas.</li><li>Dieta blanda y fría o tibia; no mastique de ese lado hasta que se le indique.</li><li><b>No fume</b> durante el periodo indicado: el tabaco es una de las principales causas de pérdida del injerto.</li><li>Si el injerto fue en la zona superior posterior, no se suene la nariz con fuerza y estornude con la boca abierta durante 2 semanas.</li><li>No cepille la zona hasta que se le indique; use el enjuague recomendado.</li><li>Es posible sentir algunos <b>granitos</b> del material los primeros días.</li><li>Tome los medicamentos indicados y acuda a sus citas de control. Comuníquese si hay sangrado abundante, dolor que aumenta, fiebre, pus o si el material se expone. <b>Tel. 663 118 0376.</b></li></ul></div>
  <div class="box" style="margin-top:14px"><b>Constancia de indicaciones:</b> confirmo que se me entregaron y explicaron las indicaciones, las comprendí y me comprometo a seguirlas.</div>
  `,
  // ===== PERIODONCIA =====
  periodoncia: (d)=>`
  <p>Yo, <b>${esc(d.pacienteNombre||'__________')}</b>, con fecha de nacimiento <b>${d.fechaNac||'____________'}</b>, he sido informado(a) por la <b>Dra. Itzel Montserrat Gallegos Mares</b> (Céd. Prof. 13619032) y otorgo mi consentimiento para la realización de un <b>tratamiento periodontal con raspado y alisado radicular</b> (limpieza profunda) en la zona de ${d.diente?('<b>'+esc(d.diente)+'</b>'):'toda la boca'}, en los términos siguientes.</p>
<h4>1. Descripción del procedimiento</h4>
<p>La enfermedad periodontal es una <b>infección de las encías y el hueso</b> que sostienen los dientes. El tratamiento consiste en retirar, con anestesia local, el <b>sarro y las bacterias que están debajo de la encía</b> y alisar las raíces para que la encía pueda sanar. Se realiza por zonas, generalmente en varias citas, y se revisa el resultado semanas después.</p><p>No es una limpieza dental de rutina.</p>
<h4>2. Beneficios esperados</h4>
<p>Controlar la infección, disminuir el sangrado, la inflamación y el mal aliento, y frenar la pérdida de hueso para conservar los dientes.</p>
<h4>3. Riesgos y posibles complicaciones</h4>
<ul><li>Molestia, inflamación y sangrado leve los primeros días.</li><li><b>Sensibilidad</b> al frío o al tacto, que puede durar semanas.</li><li><b>Recesión de la encía</b>: al desinflamarse, los dientes pueden verse más largos y con espacios entre ellos.</li><li>Movilidad dental, que puede ser temporal o hacerse evidente porque el sarro la ocultaba.</li><li>Desprendimiento de restauraciones que ya estaban flojas.</li><li>Infección o absceso.</li><li>Persistencia de bolsas profundas que requieran <b>cirugía periodontal</b> o atención de un especialista.</li><li>Pérdida de dientes con daño avanzado, aun con el tratamiento.</li><li>Reacción a la anestesia o medicamentos.</li></ul>
<h4>4. Alternativas</h4>
<p>Cirugía periodontal, extracción de los dientes sin soporte suficiente, o no realizar el tratamiento, con riesgo de avance de la infección, pérdida de hueso y de dientes.</p>
<h4>5. Limitaciones y mantenimiento</h4>
<p>La enfermedad periodontal <b>se controla, pero no se cura de forma definitiva</b>, y el hueso perdido no se recupera con este tratamiento. El resultado depende de la higiene diaria, de dejar de fumar, del control de enfermedades como la diabetes y de acudir a las <b>citas de mantenimiento cada 3 a 4 meses</b>, o según se le indique. Estas citas tienen costo independiente.</p>
  <h4>Revisión postoperatoria y seguimiento</h4>
  <div class="box">Toda consulta de revisión o seguimiento posterior al tratamiento tiene un costo de <b>$200 MXN</b> (menor al de una consulta inicial). Esta revisión es un control clínico para detectar y atender oportunamente cualquier eventualidad, y no representa garantía de un resultado determinado.</div>
  
  <div class="acept"><b>Aceptación.</b> Manifiesto que la información me fue explicada en lenguaje comprensible, que se resolvieron mis dudas y que comprendo los alcances, riesgos, beneficios y limitaciones del procedimiento. <b>Autorizo</b> su realización, <b>así como la atención de las contingencias y urgencias</b> que pudieran derivarse, conforme al principio de libertad prescriptiva del personal de salud.</div>
  <div class="box"><b>Revocación.</b> Podré revocar este consentimiento en cualquier momento previo al inicio del procedimiento, sin que ello afecte la atención que requiera. Tratándose de paciente <b>menor de edad</b> o incapaz, el documento será suscrito por el padre, madre, tutor o representante legal.</div>
  <div class="postop"><div class="postop-h">Indicaciones Postoperatorias</div><div class="postop-t">Cuidados después del Raspado y Alisado</div><ul><li>Evite masticar y alimentos calientes hasta recuperar la sensibilidad.</li><li>Es normal cierta molestia, <b>sensibilidad</b> y ligero sangrado al cepillarse durante algunos días.</li><li>Dieta blanda las primeras 24-48 horas; evite alimentos muy calientes, picantes o con semillas pequeñas.</li><li><b>No fume</b>: retrasa la cicatrización y favorece que la enfermedad avance.</li><li>Cepille con suavidad con cepillo de cerdas suaves desde el mismo día; no deje de limpiar la zona aunque sangre un poco.</li><li>Use hilo dental, cepillo interdental y el enjuague indicado, sólo por el tiempo recomendado.</li><li>Para la sensibilidad, use la pasta dental que se le indique.</li><li>Acuda a su cita de revisión y a su mantenimiento.</li><li>Comuníquese si hay dolor intenso, inflamación creciente, pus, fiebre o sangrado que no cede. <b>Tel. 663 118 0376.</b></li></ul></div>
  <div class="box" style="margin-top:14px"><b>Constancia de indicaciones:</b> confirmo que se me entregaron y explicaron las indicaciones, las comprendí y me comprometo a seguirlas.</div>
  `,
  // ===== ORTODONCIA =====
  ortodoncia: (d)=>`
  <p>Yo, <b>${esc(d.pacienteNombre||'__________')}</b>, con fecha de nacimiento <b>${d.fechaNac||'____________'}</b>, he sido informado(a) por la <b>Dra. Itzel Montserrat Gallegos Mares</b> (Céd. Prof. 13619032) y otorgo mi consentimiento para un <b>tratamiento de ortodoncia</b>, en los términos siguientes.</p>
${d.orto&&(d.orto.aparato||d.orto.meses)?`<p>${d.orto.aparato?`<b>Aparatología:</b> ${esc(d.orto.aparato)}. `:''}${d.orto.meses?`<b>Duración estimada:</b> ${esc(d.orto.meses)} meses.`:''}</p>`:''}
<h4>1. En qué consiste el tratamiento</h4>
<p>La ortodoncia mueve los dientes de forma gradual mediante aparatos fijos o removibles que se activan cita con cita. Es un tratamiento largo y por etapas: el resultado no depende de una sola intervención, sino de la suma de todas las citas a lo largo de meses.</p>
<h4>2. Beneficios esperados</h4>
<ul><li>Alinear los dientes y corregir apiñamiento, espacios o rotaciones.</li><li>Mejorar la mordida y la forma en que los dientes ocluyen entre sí.</li><li>Facilitar la higiene, ya que los dientes alineados se limpian mejor.</li><li>Mejorar la apariencia de la sonrisa y el perfil.</li><li>Preparar la boca para otros tratamientos, cuando se requiere espacio o mejor posición.</li></ul>
<h4>3. Riesgos y posibles complicaciones</h4>
<ul><li>Molestia y dolor los primeros días de cada activación, y llagas o roces en labios y carrillos.</li><li><b>Caries y manchas blancas</b> alrededor de los aparatos si la higiene no es adecuada. Es el riesgo más frecuente y depende directamente del paciente.</li><li>Inflamación de encías y, en casos de higiene deficiente, pérdida de soporte óseo.</li><li><b>Reabsorción radicular</b>: acortamiento de la raíz de algunos dientes. Es impredecible y en la mayoría de los casos no compromete la vida del diente, pero puede ocurrir.</li><li>Desprendimiento de brackets por morder alimentos duros o pegajosos, lo que alarga el tratamiento.</li><li>Problemas de articulación (dolor o ruido al abrir la boca), que pueden aparecer, mejorar o empeorar durante el tratamiento sin relación directa con la ortodoncia.</li><li>Devitalización de un diente que haya sufrido un golpe previo, requiriendo endodoncia.</li><li><b>Recidiva</b>: los dientes tienden a regresar a su posición original si no se usan los retenedores.</li><li>Necesidad de extracciones, o de tratamientos adicionales no previstos al inicio, según evolucione el caso.</li></ul>
<h4>4. Alternativas</h4>
<ul><li>Alineadores transparentes: más estéticos y removibles, con mayor costo y no indicados en todos los casos.</li><li>Brackets estéticos o de autoligado: misma mecánica, distinto material o sistema, con mayor costo.</li><li>Tratamiento restaurativo (carillas o coronas) para casos leves en los que sólo se busca apariencia.</li><li>No realizar el tratamiento: los dientes permanecen como están, con el riesgo de que el apiñamiento, el desgaste o los problemas de mordida avancen con el tiempo.</li></ul>
<h4>5. Resultados: lo que se puede esperar</h4>
<p>La ortodoncia es un tratamiento biológico, no mecánico: depende de cómo responda el hueso y la encía de cada persona.</p><p><b>Resultado óptimo.</b> Alineación completa, mordida corregida y estabilidad a largo plazo. Requiere asistencia puntual a todas las citas, buena higiene, uso correcto de elásticos y aparatos auxiliares, y uso indefinido de retenedores al terminar.</p><p><b>Resultado limitado.</b> En algunos casos no es posible alcanzar la corrección total, por la forma o el tamaño del hueso, la posición de las raíces, dientes ausentes o de forma irregular, la edad, hábitos como respirar por la boca o empujar con la lengua, o la falta de colaboración. En esos casos se busca la mejor corrección posible.</p><p><b>No se garantiza un resultado estético determinado.</b> Se garantiza el uso de una técnica adecuada, el seguimiento del caso y la información honesta sobre su evolución.</p>
<h4>6. Compromisos del paciente</h4>
<ul><li><b>Asistir a todas las citas de activación.</b> Cada cita faltada detiene el movimiento y alarga el tratamiento. Más de dos faltas seguidas sin aviso pueden dar lugar a la suspensión del caso.</li><li><b>Cuidar la aparatología.</b> No morder alimentos duros o pegajosos ni objetos como plumas o uñas, y cortar en trozos pequeños manzana, zanahoria y alimentos similares.</li><li><b>Avisar de inmediato</b> si se desprende un bracket, se sale o se rompe un arco, o algo pica.</li><li><b>Higiene estricta:</b> cepillado después de cada comida, cepillo interdental, hilo dental con enhebrador y, de ser posible, irrigador bucal.</li><li><b>Usar los elásticos y aparatos auxiliares</b> el tiempo indicado.</li><li><b>Acudir a sus limpiezas dentales</b> durante el tratamiento.</li><li><b>Usar los retenedores</b> al terminar, según se indique.</li></ul>
<h4>7. Duración estimada</h4>
<p>La duración es una <b>estimación clínica, no un plazo garantizado</b>. Puede acortarse o alargarse según la respuesta biológica, la asistencia a las citas, la colaboración con elásticos y los desprendimientos. Las prórrogas derivadas de faltas o desprendimientos generan mensualidades adicionales.</p>
<h4>8. Costo y pagos</h4>
${d.orto&&d.orto.colocacion?`<p><b>Colocación:</b> ${esc(d.orto.colocacion)}. <b>Mensualidad:</b> ${esc(d.orto.mensual||'__________')}.</p>`:'<p>El costo, la mensualidad y, en su caso, la cobertura de su aseguranza se detallan en su plan de tratamiento por escrito.</p>'}<p>La mensualidad se cubre <b>cada mes mientras dure el tratamiento, asista o no el paciente a su cita</b>, ya que corresponde al seguimiento del caso y no a la cita individual. Si una mensualidad permanece sin cubrirse, el consultorio podrá suspender las citas de activación hasta regularizar el pago.</p><p>La suspensión no detiene el tratamiento biológicamente: los dientes siguen bajo la fuerza de los aparatos sin control. <b>En caso de abandono, el paciente deberá acudir a que se le retire la aparatología</b>; permanecer con aparatos sin control es un riesgo para sus dientes y encías, del cual queda advertido.</p>
<h4>9. Lo que incluye y lo que no</h4>
<p><b>Incluye:</b> las citas de activación programadas, los cambios de arco, ligaduras y ajustes propios de cada cita, y la recementación de brackets desprendidos por causas ajenas al paciente.</p><p><b>No incluye:</b> estudios radiográficos, modelos y fotografías iniciales, salvo que se indique lo contrario; limpiezas, resinas u otros tratamientos; extracciones; aparatos auxiliares o de anclaje; la reposición de aparatos perdidos o rotos por mal uso; ni las consultas ajenas a la cita regular.</p><p><b>Los retenedores no están incluidos.</b> Se cotizan aparte unos meses antes de concluir y son indispensables para conservar el resultado.</p>
  <h4>Revisión postoperatoria y seguimiento</h4>
  <div class="box">Toda consulta de revisión o seguimiento posterior al tratamiento tiene un costo de <b>$200 MXN</b> (menor al de una consulta inicial). Esta revisión es un control clínico para detectar y atender oportunamente cualquier eventualidad, y no representa garantía de un resultado determinado.</div>
  
  <div class="acept"><b>Aceptación.</b> Manifiesto que la información me fue explicada en lenguaje comprensible, que se resolvieron mis dudas y que comprendo los alcances, riesgos, beneficios y limitaciones del procedimiento. <b>Autorizo</b> su realización, <b>así como la atención de las contingencias y urgencias</b> que pudieran derivarse, conforme al principio de libertad prescriptiva del personal de salud.</div>
  <div class="box"><b>Revocación.</b> Podré revocar este consentimiento en cualquier momento previo al inicio del procedimiento, sin que ello afecte la atención que requiera. Tratándose de paciente <b>menor de edad</b> o incapaz, el documento será suscrito por el padre, madre, tutor o representante legal.</div>
  <div class="postop"><div class="postop-h">Indicaciones</div><div class="postop-t">Cuidados con sus Brackets</div><ul><li>Es normal sentir <b>presión o molestia</b> los primeros 3-5 días; tome el analgésico indicado.</li><li>Use <b>cera de ortodoncia</b> donde un bracket o arco le roce.</li><li>Dieta blanda los primeros días y nada de hielo, chicle, caramelos ni palomitas durante todo el tratamiento.</li><li>Cepille después de cada comida, alrededor de cada bracket y a lo largo de la encía.</li><li>Comuníquese si se desprende un bracket, si un arco pica o si el dolor no cede. <b>Tel. 663 118 0376.</b></li></ul></div>
  <div class="box" style="margin-top:14px"><b>Constancia de indicaciones:</b> confirmo que se me entregaron y explicaron las indicaciones, las comprendí y me comprometo a seguirlas.</div>
  `,
};

export const DOCTORA_NOMBRE = 'Dra. Itzel Montserrat Gallegos Mares';

export const DOCTORA_CEDULA = '13619032';

export function aparatoDe(ua){
  const t = String(ua || '');
  if(/iPad/i.test(t)) return 'iPad del consultorio';
  if(/iPhone/i.test(t)) return 'iPhone';
  if(/Android/i.test(t)) return 'tableta o teléfono Android';
  if(/Macintosh|Mac OS/i.test(t)) return 'Mac del consultorio';
  if(/Windows/i.test(t)) return 'computadora Windows';
  return t ? 'navegador del consultorio' : '';
}

export function selloConsent(d){
  const lugar = (d && d.lugar) || 'Tijuana, Baja California';
  const cuando = (d && (d.selloTexto || d.fechaLarga)) || '';
  const ap = aparatoDe(d && d.dispositivo);
  const huella = d && d.huella ? String(d.huella).slice(0,16) : '';
  return `<div class="cf-sello">
    <b>Sello del sistema:</b> ${esc(lugar)}${cuando ? ', a ' + esc(cuando) : ''}${
      ap ? ' · ' + esc(ap) : ''}
    ${huella ? `<span class="cf-sello-h">Huella del documento: ${esc(huella)}…</span>` : ''}
    <span class="cf-sello-h">Resguardado en el expediente electrónico · NOM-004-SSA3-2012</span>
  </div>`;
}

export function bloqueFirmas(d){
  /* El nombre y la fecha de nacimiento escritos a mano. Si no los
     escribió, ni siquiera salen: nada de recuadros vacíos. */
  const mano = (d.conPadsDeMano || d.firmas?.nombre || d.firmas?.nacimiento)
    ? `<div class="cf-firmas">
        <div class="cf-f">
          <div class="cf-linea" data-firma="nombre"></div>
          <div class="cf-pie"><b></b><span>Nombre completo, de su puño y letra</span></div>
        </div>
        <div class="cf-f">
          <div class="cf-linea" data-firma="nacimiento"></div>
          <div class="cf-pie"><b></b><span>Fecha de nacimiento, de su puño y letra</span></div>
        </div>
      </div>` : '';

  const testigo = (n, nombre, cedula) => `
    <div class="cf-f">
      <div class="cf-linea" data-firma="testigo${n}"></div>
      <div class="cf-pie"><b>${esc(nombre||'')}</b><span>Testigo${
        cedula ? ' · Céd. Prof. ' + esc(cedula) : ''}</span></div>
    </div>`;

  return `
  ${mano}
  <div class="cf-firmas">
    <div class="cf-f">
      <div class="cf-linea" data-firma="paciente"></div>
      <div class="cf-pie"><b>${esc(d.pacienteNombre||'')}</b><span>Paciente o representante legal</span></div>
    </div>
    <div class="cf-f">
      <div class="cf-linea" data-firma="doctora"></div>
      <div class="cf-pie"><b>${esc(d.doctoraNombre||DOCTORA_NOMBRE)}</b><span>Ced. Prof. ${esc(d.doctoraCedula||DOCTORA_CEDULA)}</span></div>
    </div>
  </div>
  <div class="cf-firmas">
    ${testigo(1, d.testigo1, d.testigo1_ced)}
    ${testigo(2, d.testigo2, d.testigo2_ced)}
  </div>
  <div class="cf-lugar">${esc(d.lugar||'Tijuana, Baja California')} &middot; ${esc(d.fechaLarga||'')}</div>`;
}

export function camposDe(texto){
  const out = [], re = /\[([^\]<>]*)\]/g;
  let m; while((m = re.exec(texto || '')) !== null) if(!out.includes(m[1])) out.push(m[1]);
  return out;
}

export function campoSugerido(nombre, d){
  const n = String(nombre || '').toLowerCase();
  if(/tutor|padre|madre|parentesco|responsable/.test(n)) return '';
  if(/nacimiento/.test(n)) return d?.fechaNac || '';
  if(/nombre/.test(n))     return d?.pacienteNombre || '';
  if(/tel[eé]fono|tel\b/.test(n)) return d?.tel || '';
  if(/diente|pieza|órgano|organo/.test(n)) return d?.piezas || '';
  if(/^fecha$|fecha de hoy|lugar y fecha/.test(n)) return d?.fechaLarga || '';
  return '';
}

export function cuerpoPropio(tpl, d){
  const llenos = (d && d.campos) || {};
  const crudo = tpl.texto || '';
  const esHtml = /<(p|div|ul|ol|li|h[1-6]|b|i|u|strong|em|br|span)[ >]/i.test(crudo);
  const t = esHtml ? crudo
    : esc(crudo).split(/\n\s*\n|\n/).filter(x => x.trim()).map(p => `<p>${p}</p>`).join('');
  return t.replace(/\[([^\]<>]*)\]/g, (todo, g) => {
    const v = llenos[g] && String(llenos[g]).trim();
    if(!v) return `<span class="cf-hueco">[${esc(g)}]</span>`;
    if(v.indexOf('data:image') === 0) return `<img class="cf-tinta-campo" src="${v}" alt="">`;
    return esc(v);
  });
}

export function consentSugerido(nombre){
  const n = String(nombre || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  if(!n || /valoracion|consulta|revision|ajuste|mensualidad|retiro|retenedor|alineador/.test(n)) return null;
  if(/ortodon|bracket/.test(n))                                          return 'ortodoncia';
  if(/implante/.test(n))   return /corona|pilar|aditamento|sobre implante/.test(n) ? 'zirconia' : 'implante';
  if(/injerto|regeneracion osea/.test(n))                                return 'injerto';
  if(/cirugia|alargamiento|gingivect|frenect/.test(n) && !/molar|extracc/.test(n)) return null;
  if(/profunda|raspado|curetaje|alisado|periodont/.test(n))              return 'periodoncia';
  if(/carilla/.test(n))                                                  return 'carilla';
  if(/incrustaci|\b(in|on|over)lay/.test(n))                             return 'incrustacion';
  if(/endodoncia|conducto/.test(n))                                      return 'endodoncia';
  if(/blanqueamiento/.test(n)) return /limpieza|ultrasonido/.test(n) ? 'blanq_limpieza' : 'blanq_profilaxis';
  if(/resina|obturaci|amalgama/.test(n))                                 return 'resina';
  if(/corona|zirconia|funda/.test(n))                                    return 'zirconia';
  if(/extracci|exodoncia|juicio|tercer molar|cordal/.test(n))            return 'extraccion';
  if(/limpieza|profilaxis|detartraje/.test(n))                           return 'limpieza';
  return null;
}

export function consentFalta(nombre){
  return /alineador|puente|protesis|dentadura|alargamiento|gingivect|frenect|cirugia/.test(String(nombre || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')) && !consentSugerido(nombre);
}

export function ortoConsent(o, conSeguro){
  if(!o) return null;
  const m = v => Number(v) > 0 ? '$' + Number(v).toLocaleString('es-MX') + ' ' + (o.moneda || 'MXN') : '';
  return { aparato: o.aparato || '', meses: o.meses || '', ...(conSeguro ? {} : { colocacion: m(o.colocacion), mensual: m(o.ajuste_valor) }) };
}

export function membreteConsent(d){
  const cfg = (d && d.cfg) || {};
  const quien = (d && d.doctoraNombre) || DOCTORA_NOMBRE;
  const ced   = (d && d.doctoraCedula) || DOCTORA_CEDULA;
  const renglones = [
    cfg.clinica_dir,
    [cfg.clinica_tel ? 'Tel. ' + cfg.clinica_tel : '', cfg.clinica_email].filter(Boolean).join(' · '),
    ced ? 'Céd. Prof. ' + ced : ''
  ].filter(Boolean);
  return `<div class="cf-mem">
    <img class="cf-mem-logo" src="logo-itzel-transparente.png" alt="" onerror="this.remove()">
    <div class="cf-mem-datos"><b>${esc(quien)}</b>${
      renglones.map(r => `<span>${esc(r)}</span>`).join('')}</div>
  </div>`;
}
