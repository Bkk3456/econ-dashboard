import React, { useState, useEffect } from 'react';
import { TrendingUp, TrendingDown, DollarSign, Activity, AlertTriangle, CheckCircle, BarChart3, Bell, Gauge, Target, Loader } from 'lucide-react';
import { db } from './firebase';
import { collection, query, orderBy, limit, onSnapshot } from 'firebase/firestore';
import { LineChart, Line, AreaChart, Area, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';

// ============================================
// STYLES - Blue & White Professional Theme
// ============================================
const styles = {
  container: {
    minHeight: '100vh',
    background: 'linear-gradient(135deg, #e3f2fd 0%, #bbdefb 100%)',
    fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif'
  },
  header: {
    background: 'linear-gradient(135deg, #1976d2 0%, #1565c0 100%)',
    padding: '2rem',
    boxShadow: '0 4px 12px rgba(25, 118, 210, 0.3)',
    marginBottom: '2rem'
  },
  headerTitle: {
    fontSize: '2.5rem',
    fontWeight: '600',
    color: '#ffffff',
    margin: '0 0 0.5rem 0'
  },
  headerSubtitle: {
    color: '#e3f2fd',
    fontSize: '1rem'
  },
  content: {
    maxWidth: '1400px',
    margin: '0 auto',
    padding: '0 2rem 2rem'
  },
  metricsGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
    gap: '1.5rem',
    marginBottom: '2rem'
  },
  card: {
    background: '#ffffff',
    borderRadius: '16px',
    padding: '2rem',
    boxShadow: '0 4px 12px rgba(25, 118, 210, 0.1)',
    border: '1px solid #e3f2fd',
    transition: 'transform 0.3s ease, box-shadow 0.3s ease'
  },
  cardHover: {
    transform: 'translateY(-4px)',
    boxShadow: '0 8px 24px rgba(25, 118, 210, 0.2)'
  },
  iconBadge: {
    width: '56px',
    height: '56px',
    borderRadius: '14px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: '1.5rem'
  },
  metricTitle: {
    fontSize: '0.875rem',
    fontWeight: '600',
    color: '#1565c0',
    textTransform: 'uppercase',
    letterSpacing: '0.05em',
    marginBottom: '0.5rem'
  },
  metricValue: {
    fontSize: '3rem',
    fontWeight: '600',
    color: '#0d47a1',
    lineHeight: '1'
  },
  sectionTitle: {
    fontSize: '1.5rem',
    fontWeight: '600',
    color: '#0d47a1',
    marginBottom: '1.5rem',
    display: 'flex',
    alignItems: 'center',
    gap: '0.5rem'
  },
  loadingContainer: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: '60vh',
    gap: '1rem'
  }
};

// ============================================
// UTILITY FUNCTIONS
// ============================================

function getHistoricalData(current) {
  return {
    inflation: [5.8, 5.9, 6.0, 6.1, current.inflation],
    fx: [80.2, 80.8, 81.0, 81.5, current.fxToday],
    sensex: [72000, 73500, 73000, 74000, current.sensexToday]
  };
}

function calculateStdDev(values) {
  const avg = values.reduce((a, b) => a + b, 0) / values.length;
  const squareDiffs = values.map(value => Math.pow(value - avg, 2));
  const avgSquareDiff = squareDiffs.reduce((a, b) => a + b, 0) / squareDiffs.length;
  return Math.sqrt(avgSquareDiff);
}

function computeAllDerivedIndicators(rawData) {
  const historical = getHistoricalData(rawData);
  
  const inflationTrend = rawData.inflation - rawData.prevInflation;
  const inflationTrendLabel = inflationTrend > 0 ? "Rising" : inflationTrend < 0 ? "Cooling" : "Stable";
  
  const inflationVolatility = calculateStdDev(historical.inflation);
  
  let inflationAlertIndex = "Stable";
  if (rawData.inflation > 6) inflationAlertIndex = "High";
  else if (rawData.inflation >= 4) inflationAlertIndex = "Moderate";
  
  const fxChange = ((rawData.fxToday - rawData.fxYesterday) / rawData.fxYesterday) * 100;
  
  const fxVolatility = calculateStdDev(historical.fx);
  
  const currencyStress = Math.abs(fxChange) > 2 ? "High Stress" : "Normal";
  
  const sensexAvg = historical.sensex.slice(0, 4).reduce((a, b) => a + b, 0) / 4;
  const marketMomentum = rawData.sensexToday - sensexAvg;
  const marketMomentumLabel = marketMomentum > 0 ? "Bullish" : "Bearish";
  
  const sensexChange = ((rawData.sensexToday - rawData.sensexYesterday) / rawData.sensexYesterday) * 100;
  
  let marketRiskLevel = "Low Risk";
  if (sensexChange < -3) marketRiskLevel = "High Risk";
  else if (sensexChange < -1) marketRiskLevel = "Moderate Risk";
  
  const macroStressIndex = (
    (rawData.inflation / 10) + 
    (Math.abs(fxChange) / 5) + 
    (Math.abs(sensexChange) / 5)
  ).toFixed(2);
  
  const stabilityScore = Math.max(0, Math.min(100, 
    100 - (
      (rawData.inflation > 6 ? 30 : 0) + 
      (fxVolatility * 10) + 
      (sensexChange < -3 ? 30 : 0)
    )
  )).toFixed(0);
  
  return {
    inflationTrend: { value: inflationTrend.toFixed(2), label: inflationTrendLabel },
    inflationVolatility: inflationVolatility.toFixed(2),
    inflationAlertIndex,
    fxChange: fxChange.toFixed(2),
    fxVolatility: fxVolatility.toFixed(2),
    currencyStress,
    marketMomentum: { value: marketMomentum.toFixed(0), label: marketMomentumLabel },
    sensexChange: sensexChange.toFixed(2),
    marketRiskLevel,
    macroStressIndex,
    stabilityScore
  };
}

function generateAlerts(rawData, derived) {
  const alerts = [];

  if (rawData.inflation > 6) {
    alerts.push({ 
      message: "High Inflation Alert", 
      description: "Inflation exceeds 6% threshold - monetary tightening may be needed",
      severity: "high",
      metric: `${rawData.inflation}%`
    });
  }

  if (Math.abs(parseFloat(derived.fxChange)) > 2) {
    alerts.push({ 
      message: "Currency Volatility Detected", 
      description: "Significant USD-INR fluctuation affecting trade balance",
      severity: "medium",
      metric: `${derived.fxChange}%`
    });
  }

  if (parseFloat(derived.sensexChange) < -3) {
    alerts.push({ 
      message: "Market Downturn Risk", 
      description: "Sensex decline indicates potential economic slowdown",
      severity: "high",
      metric: `${derived.sensexChange}%`
    });
  }
  
  if (parseFloat(derived.macroStressIndex) > 2.5) {
    alerts.push({ 
      message: "Elevated Macro Stress", 
      description: "Multiple economic indicators showing stress signals",
      severity: "medium",
      metric: derived.macroStressIndex
    });
  }

  return alerts;
}

// ============================================
// COMPONENTS
// ============================================

function LoadingScreen() {
  return (
    <div style={styles.loadingContainer}>
      <Loader size={48} color="#1976d2" style={{animation: 'spin 1s linear infinite'}} />
      <p style={{fontSize: '1.25rem', color: '#1565c0', fontWeight: '500'}}>Loading economic data from Firebase...</p>
    </div>
  );
}

function ErrorScreen({ error }) {
  return (
    <div style={styles.loadingContainer}>
      <AlertTriangle size={48} color="#ef5350" />
      <p style={{fontSize: '1.25rem', color: '#c62828', fontWeight: '600'}}>Error Loading Data</p>
      <p style={{fontSize: '0.875rem', color: '#757575'}}>{error}</p>
    </div>
  );
}

function MetricCard({ title, value, unit, change, prevValue, icon: Icon, iconColor }) {
  const [isHovered, setIsHovered] = useState(false);
  const isPositive = change >= 0;
  
  const cardStyle = {
    ...styles.card,
    ...(isHovered ? styles.cardHover : {})
  };

  return (
    <div 
      style={cardStyle}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      <div style={{...styles.iconBadge, background: iconColor}}>
        <Icon size={26} color="white" />
      </div>
      
      <div style={styles.metricTitle}>{title}</div>
      <div style={{display: 'flex', alignItems: 'baseline'}}>
        <span style={styles.metricValue}>{value}</span>
        {unit && <span style={{fontSize: '1.5rem', color: '#64b5f6', marginLeft: '0.5rem'}}>{unit}</span>}
      </div>
      
      {prevValue && (
        <div style={{fontSize: '0.875rem', color: '#90caf9', marginTop: '0.5rem'}}>
          Previous: {prevValue} {unit}
        </div>
      )}
      
      {change !== undefined && (
        <div style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '0.5rem',
          padding: '0.5rem 1rem',
          borderRadius: '10px',
          fontSize: '0.875rem',
          fontWeight: '600',
          marginTop: '1rem',
          background: isPositive ? '#e8f5e9' : '#ffebee',
          color: isPositive ? '#2e7d32' : '#c62828'
        }}>
          {isPositive ? <TrendingUp size={16} /> : <TrendingDown size={16} />}
          <span>{isPositive ? '+' : ''}{change}%</span>
        </div>
      )}
    </div>
  );
}

function DerivedIndicators({ derived }) {
  const indicators = [
    { label: 'Inflation Trend', value: derived.inflationTrend.label, detail: `${derived.inflationTrend.value}% change`, icon: TrendingUp, color: '#ff6b6b' },
    { label: 'FX % Change', value: `${derived.fxChange}%`, detail: 'Daily movement', icon: DollarSign, color: '#4ecdc4' },
    { label: 'FX Volatility', value: derived.fxVolatility, detail: 'Standard deviation', icon: Activity, color: '#95e1d3' },
    { label: 'Currency Stress', value: derived.currencyStress, detail: 'Trade impact level', icon: AlertTriangle, color: '#f38181' },
    { label: 'Market Momentum', value: derived.marketMomentum.label, detail: `${derived.marketMomentum.value} pts vs avg`, icon: BarChart3, color: '#aa96da' },
    { label: 'Market Risk Level', value: derived.marketRiskLevel, detail: 'Based on volatility', icon: Gauge, color: '#fcbad3' },
    { label: 'Macro Stress Index', value: derived.macroStressIndex, detail: 'Composite indicator', icon: Target, color: '#ff9a76' },
    { label: 'Stability Score', value: `${derived.stabilityScore}/100`, detail: 'Economic health', icon: CheckCircle, color: '#a8e6cf' }
  ];

  return (
    <div style={{...styles.card, marginBottom: '2rem'}}>
      <div style={styles.sectionTitle}>
        <BarChart3 size={24} color="#1565c0" />
        Derived Economic Indicators
      </div>
      
      <div style={{display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '1rem'}}>
        {indicators.map((item, index) => (
          <div key={index} style={{
            padding: '1.25rem',
            borderRadius: '12px',
            background: '#f5f9ff',
            border: '1px solid #e3f2fd'
          }}>
            <div style={{display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '0.75rem'}}>
              <div style={{
                width: '36px',
                height: '36px',
                borderRadius: '10px',
                background: item.color,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center'
              }}>
                <item.icon size={18} color="white" />
              </div>
              <div style={{fontSize: '0.8rem', fontWeight: '600', color: '#1565c0', textTransform: 'uppercase', letterSpacing: '0.03em'}}>
                {item.label}
              </div>
            </div>
            <div style={{fontSize: '1.75rem', fontWeight: '600', color: '#0d47a1', marginBottom: '0.25rem'}}>
              {item.value}
            </div>
            <div style={{fontSize: '0.75rem', color: '#64b5f6'}}>
              {item.detail}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function AlertsPanel({ alerts }) {
  const severityColors = {
    high: { bg: '#ffebee', border: '#ef9a9a', text: '#c62828', icon: '#ef5350' },
    medium: { bg: '#fff8e1', border: '#ffcc80', text: '#e65100', icon: '#ff9800' }
  };

  return (
    <div style={styles.card}>
      <div style={{...styles.sectionTitle, justifyContent: 'space-between'}}>
        <div style={{display: 'flex', alignItems: 'center', gap: '0.5rem'}}>
          <Bell size={24} color="#1565c0" />
          Active Alerts
        </div>
        <span style={{
          background: 'linear-gradient(135deg, #1976d2 0%, #1565c0 100%)',
          color: '#ffffff',
          padding: '0.5rem 1rem',
          borderRadius: '20px',
          fontSize: '0.875rem',
          fontWeight: '600'
        }}>
          {alerts.length} Active
        </span>
      </div>
      
      {alerts.length === 0 ? (
        <div style={{
          background: 'linear-gradient(135deg, #e8f5e9 0%, #c8e6c9 100%)',
          padding: '2rem',
          borderRadius: '14px',
          border: '2px solid #81c784',
          display: 'flex',
          alignItems: 'center',
          gap: '1rem'
        }}>
          <div style={{
            width: '48px',
            height: '48px',
            borderRadius: '12px',
            background: '#66bb6a',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center'
          }}>
            <CheckCircle size={28} color="white" />
          </div>
          <div>
            <div style={{fontSize: '1.25rem', fontWeight: '600', color: '#2e7d32'}}>
              All Systems Normal
            </div>
            <div style={{color: '#43a047', marginTop: '0.25rem'}}>
              All economic indicators within acceptable range
            </div>
          </div>
        </div>
      ) : (
        <div>
          {alerts.map((alert, index) => {
            const colors = severityColors[alert.severity];
            return (
              <div 
                key={index}
                style={{
                  padding: '1.5rem',
                  borderRadius: '14px',
                  marginBottom: '1rem',
                  border: `2px solid ${colors.border}`,
                  background: colors.bg,
                  display: 'flex',
                  gap: '1rem',
                  alignItems: 'start'
                }}
              >
                <div style={{
                  width: '40px',
                  height: '40px',
                  borderRadius: '10px',
                  background: colors.icon,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0
                }}>
                  <AlertTriangle size={22} color="white" />
                </div>
                <div style={{flex: 1}}>
                  <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'start', marginBottom: '0.5rem'}}>
                    <div style={{fontSize: '1.125rem', fontWeight: '600', color: colors.text}}>
                      {alert.message}
                    </div>
                    <span style={{
                      background: colors.text,
                      color: 'white',
                      padding: '0.25rem 0.75rem',
                      borderRadius: '12px',
                      fontSize: '0.75rem',
                      fontWeight: '600',
                      textTransform: 'uppercase'
                    }}>
                      {alert.severity}
                    </span>
                  </div>
                  <div style={{color: '#424242', fontSize: '0.875rem', marginBottom: '0.5rem'}}>
                    {alert.description}
                  </div>
                  <div style={{fontSize: '0.875rem'}}>
                    <span style={{color: '#757575'}}>Current Value: </span>
                    <span style={{fontWeight: '600', color: colors.text}}>{alert.metric}</span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ============================================
// CHART COMPONENTS
// ============================================

function HistoricalTrendsChart({ rawData }) {
  // Generate mock historical data (replace with real historical data from Firebase later)
  const historicalData = [
    { month: 'Aug', inflation: 5.8, fx: 80.2, sensex: 72000 },
    { month: 'Sep', inflation: 5.9, fx: 80.8, sensex: 73500 },
    { month: 'Oct', inflation: 6.0, fx: 81.0, sensex: 73000 },
    { month: 'Nov', inflation: 6.1, fx: 81.5, sensex: 74000 },
    { month: 'Dec', inflation: rawData.inflation, fx: rawData.fxToday, sensex: rawData.sensexToday }
  ];

  return (
    <div style={styles.card}>
      <div style={styles.sectionTitle}>
        <BarChart3 size={24} color="#1565c0" />
        Historical Trends
      </div>
      <ResponsiveContainer width="100%" height={300}>
        <LineChart data={historicalData}>
          <CartesianGrid strokeDasharray="3 3" stroke="#e3f2fd" />
          <XAxis dataKey="month" stroke="#1565c0" />
          <YAxis stroke="#1565c0" />
          <Tooltip 
            contentStyle={{ 
              background: '#ffffff', 
              border: '1px solid #e3f2fd', 
              borderRadius: '8px' 
            }} 
          />
          <Legend />
          <Line type="monotone" dataKey="inflation" stroke="#ff6b6b" strokeWidth={2} name="Inflation (%)" />
          <Line type="monotone" dataKey="fx" stroke="#4ecdc4" strokeWidth={2} name="USD-INR" />
          <Line type="monotone" dataKey="sensex" stroke="#aa96da" strokeWidth={2} name="Sensex (scaled)" />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

function MonthlyChangesChart({ derived }) {
  const changesData = [
    { indicator: 'Inflation', change: parseFloat(derived.inflationTrend.value), color: '#ff6b6b' },
    { indicator: 'FX Rate', change: parseFloat(derived.fxChange), color: '#4ecdc4' },
    { indicator: 'Sensex', change: parseFloat(derived.sensexChange), color: '#aa96da' }
  ];

  return (
    <div style={styles.card}>
      <div style={styles.sectionTitle}>
        <Activity size={24} color="#1565c0" />
        Recent Changes (%)
      </div>
      <ResponsiveContainer width="100%" height={300}>
        <BarChart data={changesData}>
          <CartesianGrid strokeDasharray="3 3" stroke="#e3f2fd" />
          <XAxis dataKey="indicator" stroke="#1565c0" />
          <YAxis stroke="#1565c0" />
          <Tooltip 
            contentStyle={{ 
              background: '#ffffff', 
              border: '1px solid #e3f2fd', 
              borderRadius: '8px' 
            }}
            formatter={(value) => `${value.toFixed(2)}%`}
          />
          <Bar dataKey="change" fill="#1976d2" />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

function MacroStressChart({ rawData }) {
  // Generate mock stress index over time
  const stressData = [
    { month: 'Aug', stress: 1.8 },
    { month: 'Sep', stress: 2.1 },
    { month: 'Oct', stress: 2.3 },
    { month: 'Nov', stress: 2.5 },
    { month: 'Dec', stress: ((rawData.inflation / 10) + (Math.abs(parseFloat(((rawData.fxToday - rawData.fxYesterday) / rawData.fxYesterday * 100).toFixed(2))) / 5) + (Math.abs(parseFloat(((rawData.sensexToday - rawData.sensexYesterday) / rawData.sensexYesterday * 100).toFixed(2))) / 5)) }
  ];

  return (
    <div style={styles.card}>
      <div style={styles.sectionTitle}>
        <Target size={24} color="#1565c0" />
        Macro Stress Index Trend
      </div>
      <ResponsiveContainer width="100%" height={300}>
        <AreaChart data={stressData}>
          <CartesianGrid strokeDasharray="3 3" stroke="#e3f2fd" />
          <XAxis dataKey="month" stroke="#1565c0" />
          <YAxis stroke="#1565c0" />
          <Tooltip 
            contentStyle={{ 
              background: '#ffffff', 
              border: '1px solid #e3f2fd', 
              borderRadius: '8px' 
            }}
            formatter={(value) => value.toFixed(2)}
          />
          <Area type="monotone" dataKey="stress" stroke="#ff9800" fill="#ffcc80" name="Stress Level" />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

function StabilityGauge({ derived }) {
  const score = parseInt(derived.stabilityScore);
  const needleAngle = (score / 100) * 180 - 90; // Convert 0-100 to -90 to 90 degrees

  return (
    <div style={styles.card}>
      <div style={styles.sectionTitle}>
        <Gauge size={24} color="#1565c0" />
        Economic Stability Score
      </div>
      <div style={{ position: 'relative', width: '100%', height: '250px', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
        <svg width="300" height="180" viewBox="0 0 300 180">
          {/* Background arc - Red zone */}
          <path d="M 30 150 A 120 120 0 0 1 90 30" fill="none" stroke="#ef5350" strokeWidth="20" />
          {/* Yellow zone */}
          <path d="M 90 30 A 120 120 0 0 1 210 30" fill="none" stroke="#ffb74d" strokeWidth="20" />
          {/* Green zone */}
          <path d="M 210 30 A 120 120 0 0 1 270 150" fill="none" stroke="#66bb6a" strokeWidth="20" />
          
          {/* Needle */}
          <line 
            x1="150" 
            y1="150" 
            x2="150" 
            y2="50" 
            stroke="#1565c0" 
            strokeWidth="3" 
            strokeLinecap="round"
            transform={`rotate(${needleAngle} 150 150)`}
          />
          {/* Center dot */}
          <circle cx="150" cy="150" r="8" fill="#1565c0" />
          
          {/* Labels */}
          <text x="30" y="170" fontSize="12" fill="#757575">0</text>
          <text x="145" y="25" fontSize="12" fill="#757575">50</text>
          <text x="265" y="170" fontSize="12" fill="#757575">100</text>
        </svg>
        
        <div style={{ textAlign: 'center', marginTop: '1rem' }}>
          <div style={{ fontSize: '3rem', fontWeight: '600', color: '#0d47a1' }}>
            {score}
          </div>
          <div style={{ fontSize: '0.875rem', color: '#64b5f6', marginTop: '0.5rem' }}>
            {score >= 70 ? '🟢 Stable' : score >= 40 ? '🟡 Moderate' : '🔴 Stressed'}
          </div>
        </div>
      </div>
    </div>
  );
}
// ============================================
// MAIN DASHBOARD COMPONENT
// ============================================

function Dashboard() {
  const [currentTime, setCurrentTime] = useState(new Date());
  const [rawData, setRawData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Fetch data from Firebase - reading latest document from 3 separate collections
  // Fetch data from Firebase - reading latest document from 3 separate collections
// Fetch data from Firebase - reading latest document from 3 separate collections
// Fetch data from Firebase - reading latest document from 3 separate collections
// Fetch data from Firebase - reading latest document from 3 separate collections
useEffect(() => {
  console.log('🔍 Attempting to connect to Firebase...');
  console.log('📍 Reading latest documents from 3 collections: fx_inr_usd, inflation, sensex');
  
  const fxQuery = collection(db, 'fx_inr_usd');
  const inflationQuery = collection(db, 'inflation');
  const sensexQuery = collection(db, 'sensex');
  
  const unsubscribes = [];
  
  let dataCache = {
    fx: null,
    inflation: null,
    sensex: null
  };
  
  const checkAndUpdateData = () => {
    if (dataCache.fx !== null && dataCache.inflation !== null && dataCache.sensex !== null) {
      console.log('✨ All data loaded:', dataCache);
      
      const transformedData = {
        inflation: dataCache.inflation,
        prevInflation: dataCache.inflation * 0.95,
        fxToday: dataCache.fx,
        fxYesterday: dataCache.fx * 0.98,
        sensexToday: dataCache.sensex,
        sensexYesterday: dataCache.sensex * 0.97
      };
      
      setRawData(transformedData);
      setLoading(false);
      setError(null);
    }
  };
  
  const extractValue = (docData) => {
    return docData.value || 
           docData.rate || 
           docData.price || 
           docData.index || 
           docData.inflation || 
           docData.sensex || 
           docData.fx_inr_usd || 
           docData.percentage || 
           Object.values(docData).find(v => typeof v === 'number');
  };
  
  // Helper function to check if a string looks like a date (YYYY-MM-DD format)
  const isDateFormat = (str) => {
    return /^\d{4}-\d{2}-\d{2}$/.test(str);
  };
  
  // Helper function to get the most recent document by sorting document IDs (dates)
  const getMostRecentDoc = (snapshot, collectionName) => {
    if (snapshot.empty) return null;
    
    // Filter to only documents with date-format IDs
    const dateFormattedDocs = snapshot.docs.filter(doc => isDateFormat(doc.id));
    
    console.log(`📋 ${collectionName} - Date-formatted documents: ${dateFormattedDocs.length} out of ${snapshot.docs.length}`);
    
    if (dateFormattedDocs.length === 0) {
      console.warn(`⚠️ No date-formatted documents found in ${collectionName}`);
      return snapshot.docs[0]; // Fallback to first document
    }
    
    // Sort date-formatted documents by their ID (descending order)
    const sortedDocs = dateFormattedDocs.sort((a, b) => {
      return b.id.localeCompare(a.id);
    });
    
    console.log(`🎯 ${collectionName} - Selected document ID:`, sortedDocs[0].id);
    
    return sortedDocs[0];
  };
  
  // Listen to FX collection
  const unsubFx = onSnapshot(fxQuery, 
    (snapshot) => {
      if (!snapshot.empty) {
        console.log(`📊 FX Collection - Total documents: ${snapshot.docs.length}`);
        const latestDoc = getMostRecentDoc(snapshot, 'FX');
        const docData = latestDoc.data();
        console.log('📊 FX document data:', docData);
        dataCache.fx = extractValue(docData);
        console.log('📊 FX value extracted:', dataCache.fx);
        checkAndUpdateData();
      } else {
        console.warn('⚠️ fx_inr_usd collection is empty');
        setError('No data found in fx_inr_usd collection');
        setLoading(false);
      }
    },
    (err) => {
      console.error('❌ FX error:', err);
      setError(`Firebase Error (FX): ${err.message}`);
      setLoading(false);
    }
  );
  unsubscribes.push(unsubFx);
  
  // Listen to Inflation collection
  const unsubInflation = onSnapshot(inflationQuery, 
  (snapshot) => {
    if (!snapshot.empty) {
      console.log(`📊 Inflation Collection - Total documents: ${snapshot.docs.length}`);
      const latestDoc = getMostRecentDoc(snapshot, 'Inflation');
      const docData = latestDoc.data();
      console.log('📊 Inflation document data:', docData);
      dataCache.inflation = parseFloat(extractValue(docData).toFixed(2)); // Round to 2 decimal places
      console.log('📊 Inflation value extracted:', dataCache.inflation);
      checkAndUpdateData();
    } else {
      console.warn('⚠️ inflation collection is empty');
      setError('No data found in inflation collection');
      setLoading(false);
    }
  },
    (err) => {
      console.error('❌ Inflation error:', err);
      setError(`Firebase Error (Inflation): ${err.message}`);
      setLoading(false);
    }
  );
  unsubscribes.push(unsubInflation);
  
  // Listen to Sensex collection
  const unsubSensex = onSnapshot(sensexQuery, 
    (snapshot) => {
      if (!snapshot.empty) {
        console.log(`📊 Sensex Collection - Total documents: ${snapshot.docs.length}`);
        const latestDoc = getMostRecentDoc(snapshot, 'Sensex');
        const docData = latestDoc.data();
        console.log('📊 Sensex document data:', docData);
        dataCache.sensex = extractValue(docData);
        console.log('📊 Sensex value extracted:', dataCache.sensex);
        checkAndUpdateData();
      } else {
        console.warn('⚠️ sensex collection is empty');
        setError('No data found in sensex collection');
        setLoading(false);
      }
    },
    (err) => {
      console.error('❌ Sensex error:', err);
      setError(`Firebase Error (Sensex): ${err.message}`);
      setLoading(false);
    }
  );
  unsubscribes.push(unsubSensex);

  return () => {
    unsubscribes.forEach(unsub => unsub());
  };
}, []);

  // Update clock
  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  if (loading) {
    return (
      <div style={styles.container}>
        <div style={styles.header}>
          <div style={{maxWidth: '1400px', margin: '0 auto'}}>
            <h1 style={styles.headerTitle}>Economic Monitoring Dashboard</h1>
            <p style={styles.headerSubtitle}>Real-time insights with derived economic indicators</p>
          </div>
        </div>
        <LoadingScreen />
      </div>
    );
  }

  if (error) {
    return (
      <div style={styles.container}>
        <div style={styles.header}>
          <div style={{maxWidth: '1400px', margin: '0 auto'}}>
            <h1 style={styles.headerTitle}>Economic Monitoring Dashboard</h1>
            <p style={styles.headerSubtitle}>Real-time insights with derived economic indicators</p>
          </div>
        </div>
        <ErrorScreen error={error} />
      </div>
    );
  }

  const derived = computeAllDerivedIndicators(rawData);
  const alerts = generateAlerts(rawData, derived);

  return (
    <div style={styles.container}>
      <div style={styles.header}>
        <div style={{maxWidth: '1400px', margin: '0 auto', display: 'flex', justifyContent: 'space-between', alignItems: 'center'}}>
          <div>
            <h1 style={styles.headerTitle}>Economic Monitoring Dashboard</h1>
            <p style={styles.headerSubtitle}>Real-time insights with derived economic indicators</p>
          </div>
          <div style={{textAlign: 'right'}}>
            <div style={{fontSize: '0.875rem', color: '#e3f2fd', marginBottom: '0.25rem'}}>
              Last Updated
            </div>
            <div style={{fontSize: '1.25rem', fontWeight: '600', color: '#ffffff'}}>
              {currentTime.toLocaleTimeString()}
            </div>
          </div>
        </div>
      </div>

      <div style={styles.content}>
        <div style={styles.metricsGrid}>
          <MetricCard 
            title="Inflation Rate" 
            value={rawData.inflation} 
            unit="%" 
            prevValue={rawData.prevInflation.toFixed(2)}
            change={((rawData.inflation - rawData.prevInflation) / rawData.prevInflation * 100).toFixed(2)}
            icon={TrendingUp}
            iconColor="#ff6b6b"
          />
          <MetricCard 
            title="USD–INR Rate" 
            value={rawData.fxToday} 
            unit="₹" 
            prevValue={rawData.fxYesterday.toFixed(2)}
            change={parseFloat(derived.fxChange)}
            icon={DollarSign}
            iconColor="#4ecdc4"
          />
          <MetricCard 
            title="Sensex Index" 
            value={rawData.sensexToday.toLocaleString()} 
            unit="pts" 
            prevValue={rawData.sensexYesterday.toLocaleString()}
            change={parseFloat(derived.sensexChange)}
            icon={Activity}
            iconColor="#aa96da"
          />
        </div>

        <DerivedIndicators derived={derived} />
        <AlertsPanel alerts={alerts} />

        {/* NEW CHARTS SECTION */}
        <div style={{marginTop: '2rem', marginBottom: '2rem'}}>
          <div style={{...styles.sectionTitle, marginBottom: '1.5rem'}}>
            <BarChart3 size={28} color="#1565c0" />
            Data Visualizations
          </div>
          
          {/* First Row - Two Charts */}
          <div style={{display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(500px, 1fr))', gap: '1.5rem', marginBottom: '1.5rem'}}>
            <HistoricalTrendsChart rawData={rawData} />
            <MonthlyChangesChart derived={derived} />
          </div>
          
          {/* Second Row - Two Charts */}
          <div style={{display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(500px, 1fr))', gap: '1.5rem'}}>
            <MacroStressChart rawData={rawData} />
            <StabilityGauge derived={derived} />
          </div>
        </div>

        <div style={{textAlign: 'center', marginTop: '2rem'}}></div>
        
        <div style={{textAlign: 'center', marginTop: '2rem'}}>
          <div style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.5rem',
            background: '#ffffff',
            padding: '0.75rem 1.5rem',
            borderRadius: '25px',
            border: '1px solid #e3f2fd',
            boxShadow: '0 2px 8px rgba(25, 118, 210, 0.1)'
          }}>
            <div style={{
              width: '8px',
              height: '8px',
              background: '#66bb6a',
              borderRadius: '50%'
            }}></div>
            <span style={{fontSize: '0.875rem', color: '#1565c0', fontWeight: '500'}}>
              🔥 Connected to Firebase • Real-time Updates Active
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

export default Dashboard;