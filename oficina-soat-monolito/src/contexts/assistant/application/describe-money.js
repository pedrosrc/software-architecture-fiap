const formatter = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })

export const describeMoney = (value) => formatter.format(value).replace(/\u00a0/g, ' ')
