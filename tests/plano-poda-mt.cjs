const assert=require('node:assert/strict'),P=require('../docs/plano-poda-mt-core.js');
const base={tipo:'arbora-plano-poda-mt-chaves',esquemas:{'RD-PD-001':'PODA','RD-INSP-011':'INSPEÇÃO','RD-MC-029':'PODA'},dadosEsquema:{'PD - PODA DE ÁRVORE MT- RD':['MT','PODA','PODA','MT'],'INSPR - INSPEÇÃO VISUAL MT - RD':['MT','INSPEÇÃO','VISUAL','MT'],'MC - MANUTENÇÃO CORRETIVA PODA DE ÁRVORE MT- RD':['MT','MANUTENÇÃO','PODA','MT']},
 chaves:[{c:'K1',t:'1',polo:'Rio Branco',conj:'TAQUARI',alim:'A1',postes:10,rank:2,lista:1,id:1},{c:'K2',t:'2',polo:'RBR',conj:'TAQUARÍ',alim:'A1',postes:5,rank:1,lista:1},{c:'K3',t:'3',polo:'RBR',alim:'A1',postes:3,rank:0.5}]};
const H1='OS_INT_PRIMARIA\tNUM_OS_PRIMARIA\tNUM_OPERATIVO\tALIMENTADOR\tSTATUS_OS\tPRIORIDADE\tCOD_ESQUEMA\tDESC_ESQUEMA\tDATA_CRIACAO\tCOORD_X\tCOORD_Y\tOBSERVACAO';
const os=[H1,
 '1\t"P-1  000001/2026"\tK1\tA1\tCRIADA\tALTA\tRD-PD-001\t"PD - PODA DE ÁRVORE MT- RD"\t"01/03/2026 10:00:00"\t620000\t8890000\t"linha\ncom quebra"',
 '2\t"P-1  000002/2026"\tK2\tA1\tDESPACHADA\tURGENTE\tRD-PD-001\t"PD - PODA DE ÁRVORE MT- RD"\t"10/12/2026 10:00:00"\t620000\t8890000\t',
 '3\t"I-1  000003/2026"\tK2\tA1\tCRIADA\tALTA\tRD-INSP-011\t"INSPR - INSPEÇÃO VISUAL MT - RD"\t"09/10/2026 10:00:00"\t\t\t',
 '4\t"INATIVO  000004/2026"\tK1\tA1\tCRIADA\tALTA\tRD-PD-001\t"PD - PODA DE ÁRVORE MT- RD"\t"09/10/2026 10:00:00"\t\t\t'].join('\r\n');
const H2='OS_INT_PRIMARIA\tNUM_OS_PRIMARIA\tOS_INT_SECUNDARIA\tNUM_OS_SECUNDARIA\tNUM_OPERATIVO\tALIMENTADOR\tPRIORIDADE\tCOD_ESQUEMA\tDESC_ESQUEMA\tDATA_CRIACAO\tDATA_TERMINO\tSTATUS_OS\tCOORD_X\tCOORD_Y\tEQUIPE_EXEC';
const ex=[H2,
 '10\t"P-2  000010/2026"\t11\t"EQ-1  000011/2026"\tK1\tA1\tALTA\tRD-PD-001\t"PD - PODA DE ÁRVORE MT- RD"\t"01/09/2026 10:00:00"\t"15/10/2026 10:00:00"\tEXECUTADA\t\t\tEQ-1',
 '12\t"P-2  000012/2026"\t\t\tK1\tA1\tALTA\tRD-PD-001\t"PD - PODA DE ÁRVORE MT- RD"\t"01/09/2026 10:00:00"\t"20/10/2026 10:00:00"\tEXECUTADA\t\t\tEQ-1',
 '13\t"I-2  000013/2026"\t\t\tK1\tA1\tALTA\tRD-INSP-011\t"INSPR - INSPEÇÃO VISUAL MT - RD"\t"01/10/2026 10:00:00"\t"05/10/2026 10:00:00"\tEXECUTADA\t\t\tEQ-1'].join('\r\n');
const MOH='CodInstalação;DescPrioridade;DescEstado;TRECHO;Abrangência;"Montante da Abrang";DataCriação;Dt_limite;DataTérmino;"Número OS";CodEquipe;DescEsquema;"Origem da criação";DescOrigem;COORD_X;COORD_Y;"CAT. SERV.";"TIPO EQUIPE";CodRecurso;Quantidade;DescRecursos;DescNatureza;CodRecurso;ExecQtde;DescRecursos;DescNatureza;"Código Lote OS"';
const moA=[MOH,'A1;ALTA;CRIADA;1;K1;K1;01/03/2026;;;"P-1  000001/2026";EQ;"PD";;;0;0;;;I1208;14;"Poda LV";INSTALAR;;;;;'].join('\r\n');
const moE=[MOH,
 'A1;ALTA;EXECUTADA;1;K1;K1;01/09/2026;;15/10/2026;"EQ-1  000011/2026";EQ;"PD";;;0;0;;;;;;;I6612;3;INSTALAR;"PODAR ARVORE LINHA VIVA";',
 'A1;ALTA;EXECUTADA;1;K1;K1;01/09/2026;;15/10/2026;"EQ-1  000011/2026";EQ;"PD";;;0;0;;;;;;;I21584;3;INSTALAR;"PODA ARVORE LV";',
 'A1;ALTA;EXECUTADA;1;K1;K1;01/09/2026;;20/10/2026;"P-2  000012/2026";EQ;"PD";;;0;0;;;;;;;I1208;4;INSTALAR;"Poda linha morta";'].join('\r\n');
const d=P.montar({base,sgmOS:os,sgmExec:ex,moAberta:moA,moExec:[moE],hoje:'2026-12-16'});
const by=n=>d.os.find(o=>o.os===n);
assert.equal(by('P-1 000001/2026').q,10,'MO aberta limitada a 10 por lado');
assert.equal(by('P-1 000002/2026').q,1,'sem MO vale 1 árvore');
assert.equal(by('P-2 000010/2026').q,3,'MO pela secundária, códigos repetidos não somam');
assert.equal(by('P-2 000012/2026').q,4,'sem secundária, MO achada pela primária');
assert.ok(!d.os.some(o=>/INATIVO/.test(o.os)),'OS inativa fica fora');
assert.ok(by('P-1 000001/2026').lat<-9&&by('P-1 000001/2026').lon>-70,'UTM 19S vira lat/lon');
const r=P.calcula(d,{ciclo:P.CICLOS_PADRAO[1],hoje:'2026-12-16'});
const k=c=>r.chaves.find(x=>x.c===c);
assert.equal(k('K1').sitInsp,'Inspecionada');assert.equal(k('K2').sitInsp,'OS de inspeção aberta');assert.equal(k('K3').sitInsp,'Criar OS');
assert.equal(k('K1').podaExec,7);assert.equal(k('K1').podaPend,10);assert.equal(k('K1').podaBacklog,10,'pendente criada antes do ciclo é herdada');
assert.equal(k('K1').polo,'RBR','nome do polo vira código');assert.equal(k('K1').conj,k('K2').conj,'conjunto com e sem acento é um só');assert.equal(k('K3').conj,k('K1').conj,'sem conjunto herda do alimentador');
assert.deepEqual(r.chaves.sort((a,b)=>a.ordem-b.ordem).map(x=>x.c),['K2','K1','K3'],'T1/T2 antes da T3, na ordem da planilha');
const pend=r.podas.filter(o=>o.st==='P').sort((a,b)=>a.ordem-b.ordem);assert.equal(pend[0].prazo,'Fora do Prazo');assert.equal(pend[1].prazo,'Dentro do Prazo');
assert.ok(k('K2').alertas.some(a=>a.startsWith('OS de inspeção aberta há')));
console.log('plano-poda-mt ok');
