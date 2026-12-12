import { Router } from 'express';
import { createCarteleraPropsService } from '../services/cartelera-props.js';

export function createCarteleraRouter({ verifyToken, requireAdmin, lookup=createCarteleraPropsService() }) {
  const router=Router();
  router.get('/props', (_req,res,next)=>{res.set('Cache-Control','private, no-store');next();}, verifyToken, requireAdmin, async (req,res)=>{
    const data=await lookup({eventId:req.query.eventId, date:req.query.date});
    const code={invalid:400,disabled:503,rate_limit:429,error:502}[data.status] || 200;
    res.status(code).json(data);
  });
  return router;
}
