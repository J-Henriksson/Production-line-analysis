-- One new mail, read by Databricks AI as it arrives. :mail is the text the customer wrote.
-- ai_classify names the language and picks the step of the line the complaint points at.
SELECT ai_classify(:mail, ARRAY('Swedish', 'English', 'German', 'Finnish', 'Norwegian', 'Danish')) AS language,
       ai_classify(:mail, ARRAY(
         'shaft seal pressing', 'bearing pressing', 'impeller mounting', 'motor coupling and shaft alignment',
         'fastener torque', 'rotor balancing', 'housing machining', 'powder coating', 'stator winding',
         'controller and electrical test', 'labelling and documentation', 'packing and transport')) AS process_step
