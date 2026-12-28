import {PGlite} from '@electric-sql/pglite'; import fs from 'node:fs';
const db=new PGlite(), B=JSON.parse(fs.readFileSync('../base.json','utf8'));
const vistas=['agenda_dia_v2','agenda_envios_v2','agenda_ocupada_v2','v_finanzas','v_portal_accesos','mes_por_canal_v2','claims_tablero_v2'];
await db.exec(`create schema auth; create table auth.users(id uuid primary key, email text); create role anon; create role authenticated; create role service_role; create function auth.uid() returns uuid language sql as $$ select nullif(current_setting('t.uid',true),'')::uuid $$;
create function mi_rol() returns text language sql as $$ select current_setting('t.rol',true) $$;`);
for(const t of ['pagos_v2','tratamientos_v2','planes_v2','cheques_v2','claim_lineas_v2','cobros_programados_v2','mensajes_prog_v2','perfiles_v2','especialistas_v2','citas_v2','pacientes_v2','ortodoncia_citas_v2','seguros_v2']){
 const c=B.columnas[t].split(',').map(x=>{const i=x.lastIndexOf(':');let ty=x.slice(i+1),nn=ty.endsWith('!');ty=ty.replace('!','').replace('ARRAY','text[]');const n=x.slice(0,i);return `${n} ${ty}${n==='id'?(t==='perfiles_v2'?' primary key':' primary key default gen_random_uuid()'):nn?' not null':''}`});
 await db.exec(`create table ${t}(${c.join(',')})`);
 for(const r of B.reglas.filter(r=>r.startsWith(t+' CHECK'))) await db.exec(`alter table ${t} add ${r.slice(t.length+1)}`);
}
await db.exec(`create table if not exists config_v2(key text primary key, value text); insert into config_v2 values('ajuste_tipo3','0'),('nota_pie_plan','x\nCoronas, incrustaciones y prótesis: durante el primer año cubrimos el 50% del costo de rehacerlo; del primer al segundo año, el 25%.\ny') on conflict do nothing; create table if not exists agenda_reglas_v2(id int primary key); create table if not exists catalogo_tratamientos(id uuid primary key default gen_random_uuid(), nombre text, precio numeric)`);
const intenta=async q=>{try{await db.query(q);return 'entra'}catch(e){return 'RECHAZA: '+e.message.slice(0,80)}};
const cob=`insert into pagos_v2(monto,moneda,metodo,origen) values (5,'MXN','Efectivo','paciente')`;
console.log('antes  cobro Efectivo →',await intenta(cob)); console.log('antes  Clip →',await intenta(cob.replace('Efectivo','Clip')));
await db.exec(`insert into pacientes_v2(id,nombre) values('11111111-1111-4111-8111-111111111111','A'),('22222222-2222-4222-8222-222222222222','B');
insert into citas_v2(nombre,paciente_id,fecha,hora,pago_estado,pago_ref,pago_en,pago_monto,pago_moneda) values
('A','11111111-1111-4111-8111-111111111111','2026-12-28','16:00','pagado','r1','2026-12-27 03:00+00',599,'MXN'),
('A1','11111111-1111-4111-8111-111111111111','2026-12-29','10:00','pagado','r2','2026-12-27 03:00+00',1,'MXN'),
('B','22222222-2222-4222-8222-222222222222','2026-12-28','10:00','pagado','r3','2026-12-20 20:00+00',599,'MXN'),
('C','22222222-2222-4222-8222-222222222222','2026-12-30','10:00','pendiente','r4',null,599,'MXN');
insert into pagos_v2(paciente_id,monto,moneda,metodo,origen,fecha) values('22222222-2222-4222-8222-222222222222',599,'MXN','transferencia','paciente','2026-12-19');`);
const sql=fs.readFileSync('../arreglo.sql','utf8');
for(let i=0;i<2;i++){const r=await db.exec(sql);console.log('corrida',i+1,JSON.stringify(r.at(-1).rows))}
console.log(JSON.stringify((await db.query(`select monto,metodo,concepto,fecha::text from pagos_v2 where registrado_por='recuperado'`)).rows));
console.log('despues Efectivo →',await intenta(cob),'· Clip →',await intenta(cob.replace('Efectivo','Clip')),'· aseguranza →',await intenta(cob.replace('Efectivo','Cheque de aseguranza').replace("'paciente'","'aseguranza'")));
await db.exec(`insert into auth.users values('33333333-3333-4333-8333-333333333333','Karina@x.com')`);
console.log('acceso sin ser dueña →',await intenta(`select da_acceso('karina@x.com','K','ortodoncista','karina')`));
await db.exec(`set t.rol='dueña'`); console.log((await db.query(`select da_acceso('karina@x.com','K','ortodoncista','karina') a, da_acceso('nadie@x.com','N','especialista') b`)).rows, (await db.query('select rol,colega,email from perfiles_v2')).rows);

await db.exec(`set t.uid='33333333-3333-4333-8333-333333333333'`);
const N=async q=>{try{return (await db.query(q)).rows}catch(e){return 'RECHAZA: '+e.message}};
console.log('sin sellar', await N(`insert into ortodoncia_citas_v2(caso_id,numero,nota) values('11111111-1111-4111-8111-111111111111',1,'uno') returning id,sello`));
console.log('editar', await N(`update ortodoncia_citas_v2 set nota='dos' where numero=1 returning nota,sello`));
console.log('sellar', await N(`update ortodoncia_citas_v2 set nota='tres', sellada_en='2001-01-01', sello='falso', sellada_por='otro' where numero=1 returning nota,sello,sellada_por,sellada_en>now()-interval '1 minute' as hora_de_la_base`));
for(const q of [`update ortodoncia_citas_v2 set nota='x' where numero=1`,`update ortodoncia_citas_v2 set sellada_en=null where numero=1`,`update ortodoncia_citas_v2 set datos='{"a":1}' where numero=1`,`delete from ortodoncia_citas_v2 where numero=1`]) console.log(' ',q.slice(0,60),'→',await N(q));
console.log('aclara', JSON.stringify(await N(`update ortodoncia_citas_v2 set aclaraciones='[{"texto":"a"}]' where numero=1 returning aclaraciones`)));
console.log('borrar aclaración', await N(`update ortodoncia_citas_v2 set aclaraciones='[]' where numero=1`));
console.log('cambiarla', await N(`update ortodoncia_citas_v2 set aclaraciones='[{"texto":"z"},{"texto":"b"}]' where numero=1`));
console.log('cita borrada', await N(`update ortodoncia_citas_v2 set cita_id=null, visible_portal=false where numero=1 returning visible_portal`));
console.log('nace sellada', await N(`insert into ortodoncia_citas_v2(caso_id,nota,sellada_en) values('11111111-1111-4111-8111-111111111111','urg',now()) returning sello,sellada_por`));

await db.exec(`insert into seguros_v2(id,paciente_id,max_anual,max_anual_restante,deducible_usado) values('55555555-5555-4555-8555-555555555555','11111111-1111-4111-8111-111111111111',1500,300,50),('66666666-6666-4666-8666-666666666666','22222222-2222-4222-8222-222222222222',1000,null,null)`);
const V=`select max_anual_restante r,deducible_usado d,anio_desde::text a,anios from seguros_v2 order by id`;
console.log('seguros nuevos',JSON.stringify(await N(V))); console.log('renueva hoy',JSON.stringify(await N('select seguros_renueva()')));
await db.exec(`update seguros_v2 set anio_desde='2025-01-01'`); console.log('renueva de 2025',JSON.stringify(await N('select seguros_renueva()')),JSON.stringify(await N(V))); console.log('otra vez',JSON.stringify(await N('select seguros_renueva()')));
console.log('año en octubre',JSON.stringify(await N(`update seguros_v2 set mes_inicia=10 where max_anual=1000 returning anio_desde::text`)),JSON.stringify(await N(`select seguro_periodo(1,'2027-01-01')::text a, seguro_periodo(7,'2027-01-05')::text b`)));
for(const q of [`insert into laboratorio_v2(trabajo,paciente_id) values('Corona','11111111-1111-4111-8111-111111111111') returning enviado_en is not null ok`,`insert into espera_v2(nombre) values('x') returning estado,dias,minutos`,`insert into periodontogramas_v2(paciente_id,fecha) values('11111111-1111-4111-8111-111111111111','2026-12-01') returning id is not null ok`,`insert into criterios_v2(regla) values('r') returning alcance,estado`,`insert into cerebro_v2(tipo) values('x') returning estado`]) console.log(JSON.stringify(await N(q)));
await db.exec(`set t.rol='ortodoncista'; set role authenticated`); console.log('Karina ve criterios',JSON.stringify(await N('select count(*)::int n from criterios_v2')),'mete',JSON.stringify(await N(`insert into criterios_v2(regla) values('z')`)));
await db.exec(`reset role; set role anon`); console.log('sin sesión',JSON.stringify(await N('select * from cerebro_v2'))); await db.exec('reset role; set t.rol=\'dueña\'; set role authenticated'); console.log('dueña',JSON.stringify(await N('select count(*)::int n from criterios_v2')));

await db.exec('reset role');
console.log('especialidad',(await db.query(`select (select value from config_v2 where key='ajuste_tipo3') a, (select count(*) from grupos_v2)::int n, (select activo from grupos_v2) act, (select citas from grupos_v2) c`)).rows);
console.log((await db.query("select value from config_v2 where key='nota_pie_plan'")).rows[0].value);
