# El esquema de verdad

Aquí vive lo único que no se puede adivinar: cómo es la base de la
doctora. Sale de correr esto en el SQL Editor de Supabase y pegar el
JSON en `columnas.json`:

```sql
select c.table_name, c.column_name, c.data_type, c.is_nullable,
  (select string_agg(cc.check_clause,' | ')
     from information_schema.check_constraints cc
     join information_schema.constraint_column_usage u
       on u.constraint_name = cc.constraint_name
    where u.table_name=c.table_name and u.column_name=c.column_name) as restriccion
from information_schema.columns c
where c.table_schema='public' and c.table_name like '%_v2'
order by c.table_name, c.ordinal_position;
```

## Por qué existe

Tres deploys seguidos tronaron por lo mismo: el bot le mandaba a
`mensajes_v2` columnas que no existen (`origen`, `autor`) y después
un valor que la tabla no acepta (`direccion = 'salida'`). El banco
de pruebas finge un Supabase que acepta cualquier cosa, así que
nunca lo iba a cachar: se descubría en producción, gastando un
deploy cada vez.

Con este archivo, `pruebas/05-auditoria.mjs` compara contra lo real
y falla ANTES de subir.

## Al cambiar la base

Vuelve a correr el SQL y pega el resultado. Si el archivo se queda
viejo, la auditoría avisa en vez de fallar en silencio.
